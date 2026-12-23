import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  ForgeClient,
  ForgeMCPServer,
  attachStdioTransport,
  normalizeGrantOrigin,
  saveGrant,
  type JsonRpcNotification,
  type JsonRpcResponse,
  type ToolCallResult,
  type ToolDefinition,
} from "../src/index.js";

const TEN_DASHBOARD_TOOLS: ToolDefinition[] = [
  "dashboard_menu",
  "spaces_manage",
  "corpora_manage",
  "documents_manage",
  "xray_and_quality",
  "keys_manage",
  "usage_and_ledger",
  "billing_upgrade",
  "team_manage",
  "line_command",
].map((name) => ({
  name,
  title: `Dashboard Tool ${name}`,
  description: `Customer dashboard tool ${name}`,
  inputSchema: {
    type: "object",
    properties: {
      action: { type: "string" },
      plan: { type: "string" },
    },
  },
}));

class StdioJsonLineReader {
  private buffer = "";
  private readonly lines: Array<Record<string, unknown>> = [];
  private readonly waiters: Array<{
    predicate: (msg: Record<string, unknown>) => boolean;
    resolve: (msg: Record<string, unknown>) => void;
    reject: (err: Error) => void;
    timer: NodeJS.Timeout;
  }> = [];

  constructor(stream: PassThrough) {
    stream.setEncoding("utf8");
    stream.on("data", (chunk: string) => {
      this.buffer += chunk;
      let idx = this.buffer.indexOf("\n");
      while (idx !== -1) {
        const raw = this.buffer.slice(0, idx).trim();
        this.buffer = this.buffer.slice(idx + 1);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          this.pushFrame(parsed);
        }
        idx = this.buffer.indexOf("\n");
      }
    });
  }

  private pushFrame(frame: Record<string, unknown>): void {
    for (let i = 0; i < this.waiters.length; i++) {
      const w = this.waiters[i];
      if (w.predicate(frame)) {
        this.waiters.splice(i, 1);
        clearTimeout(w.timer);
        w.resolve(frame);
        return;
      }
    }
    this.lines.push(frame);
  }

  waitFor(
    predicate: (msg: Record<string, unknown>) => boolean,
    timeoutMs = 3000,
    label = "JSON-RPC frame",
  ): Promise<Record<string, unknown>> {
    const existingIdx = this.lines.findIndex(predicate);
    if (existingIdx !== -1) {
      const [found] = this.lines.splice(existingIdx, 1);
      return Promise.resolve(found);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex((w) => w.timer === timer);
        if (idx !== -1) this.waiters.splice(idx, 1);
        reject(new Error(`Timed out waiting for ${label} after ${timeoutMs}ms`));
      }, timeoutMs);
      this.waiters.push({ predicate, resolve, reject, timer });
    });
  }

  waitForId(id: number, timeoutMs = 3000): Promise<JsonRpcResponse> {
    return this.waitFor(
      (m) => m.id === id,
      timeoutMs,
      `response id=${id}`,
    ) as unknown as Promise<JsonRpcResponse>;
  }

  waitForNotification(method: string, timeoutMs = 3000): Promise<JsonRpcNotification> {
    return this.waitFor(
      (m) => m.id === undefined && m.method === method,
      timeoutMs,
      `notification ${method}`,
    ) as unknown as Promise<JsonRpcNotification>;
  }
}

describe("Live OAuth dashboard unlock & 30-day grant store (mcp-approve/v1)", () => {
  it("completes 1-click SSE unlock, preserves sibling grants with 0600 perms, proxies 10 dashboard tools + step-up, and self-heals on 401 revocation", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "forge-mcp-oauth-sse-"));
    const grantsDir = path.join(tmpRoot, "voxell-cfg");
    const grantsPath = path.join(grantsDir, "agent-grants.json");

    const pollTokenSecret = "pt_secret_never_in_url_or_stdout_987654";
    const approvedSecret = "vf_sk_abcd_live_session_grant_999888777";
    const siblingSecret = "vciy_sk_sibling_preserved_token_111";

    // Pre-populate sibling @vciy/mcp grant to verify coexistence.
    fs.mkdirSync(grantsDir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(
      grantsPath,
      JSON.stringify(
        {
          version: 1,
          grants: {
            "https://app.vciy.com": {
              token: siblingSecret,
              key_prefix: "vciy_sk_si",
              account: "secops@example.com",
              issued_at: "2026-12-20T00:00:00Z",
              expires_at: "2027-01-19T00:00:00Z",
            },
          },
        },
        null,
        2,
      ) + "\n",
      { mode: 0o600 },
    );

    const recordedRequests: Array<{
      method: string;
      url: string;
      headers: http.IncomingHttpHeaders;
      body: string;
    }> = [];

    let sseResponse: http.ServerResponse | null = null;
    let notifySseConnected: (() => void) | null = null;
    const sseConnectedPromise = new Promise<void>((resolve) => {
      notifySseConnected = resolve;
    });
    let simulateRevoked401 = false;

    const mockServer = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer | string) => {
        chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
      });
      req.on("end", () => {
        const rawBody = Buffer.concat(chunks).toString("utf8");
        const reqUrl = req.url || "/";
        recordedRequests.push({
          method: req.method || "GET",
          url: reqUrl,
          headers: req.headers,
          body: rawBody,
        });

        if (req.method === "POST" && reqUrl === "/api/v1/mcp/approve/start") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              user_code: "ABCD-EFGH",
              approval_url: "https://dash.voxell.ai/approve/ABCD-EFGH",
              poll_token: pollTokenSecret,
              expires_in: 300,
              interval_ms: 50,
            }),
          );
          return;
        }

        if (req.method === "GET" && reqUrl.startsWith("/api/v1/mcp/approve/events")) {
          assert.equal(reqUrl, "/api/v1/mcp/approve/events", "poll_token must never appear in query string");
          assert.equal(req.headers["x-mcp-poll-token"], pollTokenSecret);
          assert.match(String(req.headers.accept || ""), /text\/event-stream/);
          res.writeHead(200, {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
          });
          res.write(": connected\n\n");
          sseResponse = res;
          notifySseConnected?.();
          return;
        }

        if (req.method === "POST" && reqUrl === "/mcp") {
          if (simulateRevoked401) {
            res.writeHead(401, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "API key revoked" }));
            return;
          }

          assert.equal(req.headers.authorization, `Bearer ${approvedSecret}`);
          const rpc = JSON.parse(rawBody) as {
            id: number;
            method: string;
            params?: { name?: string; arguments?: Record<string, unknown> };
          };

          if (rpc.method === "tools/list") {
            // Include a duplicate starter tool name to verify deduplication.
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(
              JSON.stringify({
                jsonrpc: "2.0",
                id: rpc.id,
                result: {
                  tools: [
                    {
                      name: "resolve_library_id",
                      title: "Duplicate Remote Starter Tool",
                      description: "Should be deduplicated in favor of local starter tool",
                      inputSchema: { type: "object", properties: {} },
                    },
                    ...TEN_DASHBOARD_TOOLS,
                  ],
                },
              }),
            );
            return;
          }

          if (rpc.method === "tools/call") {
            const toolName = rpc.params?.name;
            if (toolName === "spaces_manage") {
              res.writeHead(200, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({
                  jsonrpc: "2.0",
                  id: rpc.id,
                  result: {
                    content: [{ type: "text", text: "2 active Spaces in workspace." }],
                    structuredContent: {
                      spaces: [
                        { slug: "deal_room_q4", docs: 18 },
                        { slug: "soc2_pack", docs: 42 },
                      ],
                    },
                    _meta: { trace_id: "tr_spaces_1" },
                    isError: false,
                  },
                }),
              );
              return;
            }

            if (toolName === "billing_upgrade") {
              res.writeHead(200, { "Content-Type": "application/json" });
              res.end(
                JSON.stringify({
                  jsonrpc: "2.0",
                  id: rpc.id,
                  result: {
                    content: [
                      {
                        type: "text",
                        text: "Tier-2 human step-up confirmation required to upgrade billing plan.",
                      },
                    ],
                    structuredContent: {
                      requires_step_up: true,
                      approval_url: "https://dash.voxell.ai/approve/STEP-2026",
                      requested_plan: rpc.params?.arguments?.plan ?? "pro",
                    },
                    _meta: {
                      elicitation: {
                        mode: "url",
                        url: "https://dash.voxell.ai/approve/STEP-2026",
                      },
                    },
                  },
                }),
              );
              return;
            }
          }
        }

        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "not found" }));
      });
    });

    await new Promise<void>((resolve) => mockServer.listen(0, "127.0.0.1", () => resolve()));
    const addr = mockServer.address();
    assert(addr && typeof addr === "object");
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const input = new PassThrough();
    const output = new PassThrough();
    const reader = new StdioJsonLineReader(output);

    const client = new ForgeClient({ baseUrl, grantsPath });
    const server = new ForgeMCPServer(client);
    attachStdioTransport(server, input, output);

    try {
      // 1. Initialize -> advertises tools.listChanged: true
      input.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-03-26",
            clientInfo: { name: "claude-code", version: "1.2.0" },
          },
        }) + "\n",
      );
      const initResp = await reader.waitForId(1);
      assert.deepEqual(
        (initResp.result as { capabilities: unknown }).capabilities,
        { tools: { listChanged: true } },
      );

      // 2. Unauthenticated tools/list -> starter tools + unlock_dashboard
      input.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) + "\n");
      const listBefore = await reader.waitForId(2);
      const toolsBefore = (listBefore.result as { tools: ToolDefinition[] }).tools;
      assert.ok(toolsBefore.some((t) => t.name === "unlock_dashboard"));
      const unlockDef = toolsBefore.find((t) => t.name === "unlock_dashboard")!;
      assert.equal(unlockDef.title, "Unlock Voxell Forge Dashboard Menu (1-Click Human Approve)");

      // 3. Call unlock_dashboard -> returns immediately with approval_url, user_code, _meta.elicitation
      const t0 = Date.now();
      input.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "unlock_dashboard", arguments: {} },
        }) + "\n",
      );
      const unlockResp = await reader.waitForId(3);
      const elapsedMs = Date.now() - t0;
      assert.ok(elapsedMs < 250, `unlock_dashboard must return immediately, took ${elapsedMs}ms`);

      const unlockResult = unlockResp.result as ToolCallResult;
      assert.equal(unlockResult.structuredContent?.user_code, "ABCD-EFGH");
      assert.equal(
        unlockResult.structuredContent?.approval_url,
        "https://dash.voxell.ai/approve/ABCD-EFGH",
      );
      assert.deepEqual(unlockResult._meta, {
        elicitation: {
          mode: "url",
          url: "https://dash.voxell.ai/approve/ABCD-EFGH",
        },
      });
      assert.ok(
        !JSON.stringify(unlockResp).includes(pollTokenSecret),
        "poll_token must never appear in tool response",
      );

      const startReq = recordedRequests.find((r) => r.url === "/api/v1/mcp/approve/start");
      assert(startReq);
      assert.deepEqual(JSON.parse(startReq.body), {
        client_name: "claude-code",
        requested_groups: ["build", "measure", "publish", "integrate", "settings"],
      });

      // 4. Wait for background SSE watcher to connect, then push human [Approve] event
      await sseConnectedPromise;
      assert(sseResponse);
      const issuedAt = "2026-12-23T00:05:00Z";
      const expiresAt = "2027-01-22T00:05:00Z";
      (sseResponse as http.ServerResponse).write(
        `event: approved\ndata: ${JSON.stringify({
          status: "approved",
          access_token: approvedSecret,
          key_prefix: "vf_sk_abcd",
          account: "jc@voxell.ai",
          issued_at: issuedAt,
          expires_at: expiresAt,
        })}\n\n`,
      );
      (sseResponse as http.ServerResponse).end();

      // 5. Verify notifications/tools/list_changed emitted directly on stdio output stream
      const changedNotif = await reader.waitForNotification("notifications/tools/list_changed");
      assert.deepEqual(changedNotif, {
        jsonrpc: "2.0",
        method: "notifications/tools/list_changed",
      });

      // 6. Verify 0600 agent-grants.json written and sibling https://app.vciy.com entry preserved
      const fileMode = fs.statSync(grantsPath).mode & 0o777;
      assert.equal(fileMode, 0o600);
      const savedJson = JSON.parse(fs.readFileSync(grantsPath, "utf8")) as {
        version: number;
        grants: Record<string, Record<string, unknown>>;
      };
      assert.equal(savedJson.version, 1);
      assert.equal(savedJson.grants["https://app.vciy.com"]?.token, siblingSecret);
      assert.deepEqual(savedJson.grants[baseUrl], {
        token: approvedSecret,
        key_prefix: "vf_sk_abcd",
        account: "jc@voxell.ai",
        issued_at: issuedAt,
        expires_at: expiresAt,
      });

      // 7. Next tools/list includes all 5 starter tools + all 10 remote dashboard tools (deduplicated, unlock_dashboard removed)
      input.write(JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/list" }) + "\n");
      const listAfter = await reader.waitForId(4);
      const namesAfter = (listAfter.result as { tools: ToolDefinition[] }).tools.map((t) => t.name);
      assert.ok(!namesAfter.includes("unlock_dashboard"));
      for (const dt of TEN_DASHBOARD_TOOLS) {
        assert.ok(namesAfter.includes(dt.name), `missing unlocked dashboard tool ${dt.name}`);
      }
      assert.equal(
        namesAfter.filter((n) => n === "resolve_library_id").length,
        1,
        "duplicate starter tool name must be deduplicated",
      );
      assert.equal(namesAfter.length, 15);

      // 8. Proxy spaces_manage with Authorization: Bearer vf_sk_...
      input.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 5,
          method: "tools/call",
          params: { name: "spaces_manage", arguments: { action: "list" } },
        }) + "\n",
      );
      const spacesResp = await reader.waitForId(5);
      const spacesResult = spacesResp.result as ToolCallResult;
      assert.equal(spacesResult.isError, false);
      assert.match(spacesResult.content[0].text, /2 active Spaces/);
      assert.deepEqual(spacesResult._meta, { trace_id: "tr_spaces_1" });
      assert.equal(
        (spacesResult.structuredContent?.spaces as Array<{ slug: string }>)[0].slug,
        "deal_room_q4",
      );

      // 9. Tier-2 step-up response (requires_step_up: true, approval_url) surfaces cleanly
      input.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 6,
          method: "tools/call",
          params: { name: "billing_upgrade", arguments: { plan: "enterprise" } },
        }) + "\n",
      );
      const stepUpResp = await reader.waitForId(6);
      const stepUpResult = stepUpResp.result as ToolCallResult;
      assert.equal(stepUpResult.structuredContent?.requires_step_up, true);
      assert.equal(
        stepUpResult.structuredContent?.approval_url,
        "https://dash.voxell.ai/approve/STEP-2026",
      );
      assert.deepEqual(stepUpResult._meta, {
        elicitation: {
          mode: "url",
          url: "https://dash.voxell.ai/approve/STEP-2026",
        },
      });

      // 10. Simulate HTTP 401 key revocation -> purges origin grant (preserving sibling!), emits list_changed, restores unlock_dashboard
      simulateRevoked401 = true;
      input.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 7,
          method: "tools/call",
          params: { name: "spaces_manage", arguments: { action: "list" } },
        }) + "\n",
      );
      const [revokedNotif, revokedResp] = await Promise.all([
        reader.waitForNotification("notifications/tools/list_changed"),
        reader.waitForId(7),
      ]);
      assert.equal(revokedNotif.method, "notifications/tools/list_changed");
      const revokedResult = revokedResp.result as ToolCallResult;
      assert.equal(revokedResult.isError, true);
      assert.match(revokedResult.content[0].text, /unlock_dashboard/);

      const postRevokeGrants = JSON.parse(fs.readFileSync(grantsPath, "utf8")) as {
        grants: Record<string, Record<string, unknown>>;
      };
      assert.equal(postRevokeGrants.grants[baseUrl], undefined);
      assert.equal(postRevokeGrants.grants["https://app.vciy.com"]?.token, siblingSecret);

      input.write(JSON.stringify({ jsonrpc: "2.0", id: 8, method: "tools/list" }) + "\n");
      const listPostRevoke = await reader.waitForId(8);
      const namesPostRevoke = (listPostRevoke.result as { tools: ToolDefinition[] }).tools.map(
        (t) => t.name,
      );
      assert.ok(namesPostRevoke.includes("unlock_dashboard"));
      assert.ok(!namesPostRevoke.includes("spaces_manage"));

      // Verify poll_token never leaked into any URL query string across all requests
      for (const r of recordedRequests) {
        assert.ok(!r.url.includes("?"), `unexpected query string in ${r.url}`);
        assert.ok(!r.url.includes(pollTokenSecret), `poll_token leaked in URL ${r.url}`);
      }
    } finally {
      input.end();
      server.close();
      await new Promise<void>((resolve) => mockServer.close(() => resolve()));
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("falls back to POST /api/v1/mcp/approve/poll (header-only X-MCP-Poll-Token, wait_ms: 15000) and handles 410 expiry", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "forge-mcp-oauth-poll-"));
    const grantsDir = path.join(tmpRoot, "nested-dir");
    const grantsPath = path.join(grantsDir, "agent-grants.json");
    const pollToken = "pt_poll_only_header_token_555";
    const grantedToken = "vf_sk_efgh_polled_grant_token_777";

    let pollCount = 0;
    let mode: "approve_on_second_poll" | "expire_410" = "expire_410";
    const pollRequests: Array<{ url: string; tokenHeader: string | undefined; body: string }> = [];

    const mockServer = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer | string) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
      req.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        const url = req.url || "/";

        if (req.method === "POST" && url === "/api/v1/mcp/approve/start") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              user_code: mode === "expire_410" ? "EXP1-CODE" : "POLL-OK99",
              approval_url: `https://dash.voxell.ai/approve/${mode === "expire_410" ? "EXP1-CODE" : "POLL-OK99"}`,
              poll_token: pollToken,
              expires_in: 120,
              interval_ms: 15,
            }),
          );
          return;
        }

        if (req.method === "GET" && url.startsWith("/api/v1/mcp/approve/events")) {
          // Force fallback to long-polling
          res.writeHead(404, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "SSE disabled" }));
          return;
        }

        if (req.method === "POST" && url.startsWith("/api/v1/mcp/approve/poll")) {
          pollRequests.push({
            url,
            tokenHeader:
              typeof req.headers["x-mcp-poll-token"] === "string"
                ? req.headers["x-mcp-poll-token"]
                : undefined,
            body: raw,
          });
          if (mode === "expire_410") {
            res.writeHead(410, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ status: "expired" }));
            return;
          }
          pollCount += 1;
          if (pollCount < 2) {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ status: "pending", interval_ms: 15 }));
            return;
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              status: "approved",
              access_token: grantedToken,
              account: "poll-user@voxell.ai",
            }),
          );
          return;
        }

        if (req.method === "POST" && url === "/mcp") {
          assert.equal(req.headers.authorization, `Bearer ${grantedToken}`);
          const rpc = JSON.parse(raw) as { id: number; method: string };
          if (rpc.method === "tools/list") {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(
              JSON.stringify({
                jsonrpc: "2.0",
                id: rpc.id,
                result: { tools: TEN_DASHBOARD_TOOLS },
              }),
            );
            return;
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              id: rpc.id,
              result: {
                content: [{ type: "text", text: "Dashboard menu ready." }],
                structuredContent: { menu: "ok" },
              },
            }),
          );
          return;
        }

        res.writeHead(404).end();
      });
    });

    await new Promise<void>((resolve) => mockServer.listen(0, "127.0.0.1", () => resolve()));
    const addr = mockServer.address();
    assert(addr && typeof addr === "object");
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const input = new PassThrough();
    const output = new PassThrough();
    const reader = new StdioJsonLineReader(output);
    const server = new ForgeMCPServer(new ForgeClient({ baseUrl, grantsPath }));
    attachStdioTransport(server, input, output);

    try {
      // First test 410 ticket expiry
      input.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "unlock_dashboard", arguments: { action: "start" } },
        }) + "\n",
      );
      await reader.waitForId(1);
      await new Promise((r) => setTimeout(r, 50));

      input.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: { name: "unlock_dashboard", arguments: { action: "status" } },
        }) + "\n",
      );
      const expiredStatus = await reader.waitForId(2);
      assert.equal(
        (expiredStatus.result as ToolCallResult).structuredContent?.status,
        "unauthenticated",
      );

      // Now switch mock to approve on second poll
      mode = "approve_on_second_poll";
      pollCount = 0;
      input.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "unlock_dashboard", arguments: { action: "start" } },
        }) + "\n",
      );
      await reader.waitForId(3);
      const changed = await reader.waitForNotification("notifications/tools/list_changed");
      assert.equal(changed.method, "notifications/tools/list_changed");

      // Verify directory 0700 and file 0600 modes
      assert.equal(fs.statSync(grantsDir).mode & 0o777, 0o700);
      assert.equal(fs.statSync(grantsPath).mode & 0o777, 0o600);

      // Verify every poll request sent X-MCP-Poll-Token in header only and {"wait_ms":15000}
      assert.ok(pollRequests.length >= 3);
      for (const pr of pollRequests) {
        assert.equal(pr.url, "/api/v1/mcp/approve/poll");
        assert.equal(pr.tokenHeader, pollToken);
        assert.deepEqual(JSON.parse(pr.body), { wait_ms: 15000 });
      }

      // Calling unlock_dashboard(action="status") once unlocked routes to dashboard_menu
      input.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 4,
          method: "tools/call",
          params: { name: "unlock_dashboard", arguments: { action: "status" } },
        }) + "\n",
      );
      const menuResp = await reader.waitForId(4);
      assert.equal((menuResp.result as ToolCallResult).structuredContent?.menu, "ok");
    } finally {
      input.end();
      server.close();
      await new Promise<void>((resolve) => mockServer.close(() => resolve()));
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("enforces explicit FORGE_API_KEY precedence and prunes expired stored grants cleanly", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "forge-mcp-grant-prec-"));
    const grantsPath = path.join(tmpRoot, "agent-grants.json");
    const baseUrl = "https://api.voxell.ai";

    // Save a valid grant for api.voxell.ai and a sibling grant for app.vciy.com
    saveGrant(
      "https://app.vciy.com",
      {
        token: "vciy_sk_sibling_999",
        issued_at: "2026-12-22T00:00:00Z",
        expires_at: "2027-01-21T00:00:00Z",
      },
      { grantsPath },
    );
    saveGrant(
      baseUrl,
      {
        token: "vf_sk_stored_grant_111",
        issued_at: "2026-12-22T00:00:00Z",
        expires_at: "2027-01-21T00:00:00Z",
      },
      { grantsPath },
    );

    try {
      // Explicit apiKey wins over stored grant
      const explicitClient = new ForgeClient({
        apiKey: "vf_sk_explicit_env_key_222",
        baseUrl,
        grantsPath,
      });
      assert.equal(explicitClient.apiKey, "vf_sk_explicit_env_key_222");
      assert.equal(explicitClient.authSource, "explicit");

      // Stored grant loads when apiKey is empty
      const grantClient = new ForgeClient({ apiKey: "", baseUrl, grantsPath });
      assert.equal(grantClient.apiKey, "vf_sk_stored_grant_111");
      assert.equal(grantClient.authSource, "grant");

      // Overwrite api.voxell.ai grant with an expired timestamp -> pruned cleanly while keeping sibling
      saveGrant(
        baseUrl,
        {
          token: "vf_sk_expired_grant_333",
          issued_at: "2026-10-01T00:00:00Z",
          expires_at: "2026-11-01T00:00:00Z",
        },
        { grantsPath },
      );

      const expiredClient = new ForgeClient({
        apiKey: "",
        baseUrl,
        grantsPath,
      });
      assert.equal(expiredClient.apiKey, "");
      assert.equal(expiredClient.authSource, "none");

      const afterPrune = JSON.parse(fs.readFileSync(grantsPath, "utf8")) as {
        grants: Record<string, Record<string, unknown>>;
      };
      assert.equal(afterPrune.grants[baseUrl], undefined);
      assert.equal(afterPrune.grants["https://app.vciy.com"]?.token, "vciy_sk_sibling_999");
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("aborts in-flight background approval watchers on stdin close so the CLI process exits promptly with zero secret leaks", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "forge-mcp-cli-exit-"));
    const grantsPath = path.join(tmpRoot, "agent-grants.json");
    const pollToken = "pt_cli_secret_do_not_leak_444";

    let activeEventRes: http.ServerResponse | null = null;
    let notifyWatcherConnected: (() => void) | null = null;
    const watcherConnected = new Promise<void>((resolve) => {
      notifyWatcherConnected = resolve;
    });

    const mockServer = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer | string) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
      req.on("end", () => {
        const url = req.url || "/";
        if (req.method === "POST" && url === "/api/v1/mcp/approve/start") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              user_code: "EXIT-FAST",
              approval_url: "https://dash.voxell.ai/approve/EXIT-FAST",
              poll_token: pollToken,
              expires_in: 300,
              interval_ms: 1000,
            }),
          );
          return;
        }
        if (req.method === "GET" && url.startsWith("/api/v1/mcp/approve/events")) {
          assert.equal(url, "/api/v1/mcp/approve/events");
          assert.equal(req.headers["x-mcp-poll-token"], pollToken);
          res.writeHead(200, {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
          });
          res.write(": waiting-for-human\n\n");
          activeEventRes = res;
          notifyWatcherConnected?.();
          // Intentionally keep stream open to verify client aborts on stdin close!
          return;
        }
        res.writeHead(404).end();
      });
    });

    await new Promise<void>((resolve) => mockServer.listen(0, "127.0.0.1", () => resolve()));
    const addr = mockServer.address();
    assert(addr && typeof addr === "object");
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const here = path.dirname(fileURLToPath(import.meta.url));
    const cliPath = path.join(here, "..", "src", "cli.js");

    try {
      const child = spawn(process.execPath, [cliPath], {
        env: {
          PATH: process.env.PATH ?? "",
          FORGE_BASE_URL: baseUrl,
          VOXELL_AGENT_GRANTS_PATH: grantsPath,
        },
        stdio: ["pipe", "pipe", "pipe"],
      });

      let stdoutAll = "";
      let stderrAll = "";
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (c: string) => {
        stdoutAll += c;
      });
      child.stderr.on("data", (c: string) => {
        stderrAll += c;
      });

      child.stdin.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: { protocolVersion: "2025-03-26" },
        }) + "\n",
      );
      child.stdin.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: { name: "unlock_dashboard", arguments: {} },
        }) + "\n",
      );

      await watcherConnected;

      const closeStart = Date.now();
      child.stdin.end();

      const exitCode = await new Promise<number | null>((resolve, reject) => {
        const killTimer = setTimeout(() => {
          child.kill("SIGKILL");
          reject(new Error("CLI process hung after stdin closed while approval watcher was active"));
        }, 2000);
        child.on("error", (err) => {
          clearTimeout(killTimer);
          reject(err);
        });
        child.on("close", (code) => {
          clearTimeout(killTimer);
          resolve(code);
        });
      });

      const exitDurationMs = Date.now() - closeStart;
      assert.equal(exitCode, 0);
      assert.ok(exitDurationMs < 1500, `Expected prompt exit on stdin close, took ${exitDurationMs}ms`);
      assert.equal(stderrAll, "");
      assert.ok(!stdoutAll.includes(pollToken), "poll_token must never appear on stdout");

      const lines = stdoutAll
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      assert.equal(lines.length, 2);
      for (const line of lines) {
        const frame = JSON.parse(line) as { jsonrpc: string };
        assert.equal(frame.jsonrpc, "2.0");
      }
    } finally {
      (activeEventRes as http.ServerResponse | null)?.destroy();
      await new Promise<void>((resolve) => mockServer.close(() => resolve()));
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("supports inline wait_seconds on unlock_dashboard and never purges grants on 401 when explicit FORGE_API_KEY is set", async () => {
    assert.equal(normalizeGrantOrigin("https://API.VOXELL.AI:443/mcp"), "https://api.voxell.ai");

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "forge-mcp-wait-explicit-"));
    const grantsPath = path.join(tmpRoot, "agent-grants.json");

    let return401 = false;
    const mockServer = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer | string) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
      req.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        const url = req.url || "/";
        if (req.method === "POST" && url === "/api/v1/mcp/approve/start") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              user_code: "WAIT-FAST",
              approval_url: "https://dash.voxell.ai/approve/WAIT-FAST",
              poll_token: "pt_wait_inline_777",
              expires_in: 120,
              interval_ms: 15,
            }),
          );
          return;
        }
        if (req.method === "GET" && url === "/api/v1/mcp/approve/events") {
          res.writeHead(200, { "Content-Type": "text/event-stream" });
          setTimeout(() => {
            res.write(
              `data: ${JSON.stringify({
                status: "approved",
                access_token: "vf_sk_inline_approved_token_888",
              })}\n\n`,
            );
            res.end();
          }, 25);
          return;
        }
        if (req.method === "POST" && url === "/mcp") {
          if (return401) {
            res.writeHead(401, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "Invalid explicit key" }));
            return;
          }
          const rpc = JSON.parse(raw) as { id: number; method: string };
          if (rpc.method === "tools/list") {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(
              JSON.stringify({
                jsonrpc: "2.0",
                id: rpc.id,
                result: { tools: TEN_DASHBOARD_TOOLS },
              }),
            );
            return;
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              id: rpc.id,
              result: {
                content: [{ type: "text", text: "Dashboard menu active." }],
                structuredContent: { status: "approved", menu: "active" },
              },
            }),
          );
          return;
        }
        res.writeHead(404).end();
      });
    });

    await new Promise<void>((resolve) => mockServer.listen(0, "127.0.0.1", () => resolve()));
    const addr = mockServer.address();
    assert(addr && typeof addr === "object");
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const notifications: JsonRpcNotification[] = [];
    const server = new ForgeMCPServer(new ForgeClient({ baseUrl, grantsPath }), {
      onNotification: (n) => notifications.push(n),
    });

    try {
      const inlineResp = await server.handleMessage({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "unlock_dashboard", arguments: { wait_seconds: 2 } },
      });
      assert(inlineResp && !inlineResp.error);
      const inlineRes = inlineResp.result as ToolCallResult;
      assert.equal(inlineRes.structuredContent?.menu, "active");
      assert.equal(notifications.length, 1);
      assert.equal(notifications[0].method, "notifications/tools/list_changed");

      // Now verify an explicit FORGE_API_KEY getting HTTP 401 does NOT delete agent-grants.json or emit list_changed
      return401 = true;
      const explicitNotifications: JsonRpcNotification[] = [];
      const explicitServer = new ForgeMCPServer(
        new ForgeClient({ apiKey: "vf_sk_bad_explicit_key", baseUrl, grantsPath }),
        { onNotification: (n) => explicitNotifications.push(n) },
      );
      const failResp = await explicitServer.handleMessage({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "spaces_manage", arguments: { action: "list" } },
      });
      assert(failResp && !failResp.error);
      assert.equal((failResp.result as ToolCallResult).isError, true);
      assert.equal(explicitNotifications.length, 0, "explicit key 401 must not emit list_changed");

      const preserved = JSON.parse(fs.readFileSync(grantsPath, "utf8")) as {
        grants: Record<string, { token?: string }>;
      };
      assert.equal(preserved.grants[baseUrl]?.token, "vf_sk_inline_approved_token_888");
      explicitServer.close();
    } finally {
      server.close();
      await new Promise<void>((resolve) => mockServer.close(() => resolve()));
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
