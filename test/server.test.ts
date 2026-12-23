import assert from "node:assert/strict";
import http from "node:http";
import { PassThrough } from "node:stream";
import { after, before, describe, it } from "node:test";
import {
  ForgeClient,
  ForgeMCPServer,
  PROVENANCE_FOOTER,
  SERVER_NAME,
  SERVER_VERSION,
  TOOLS,
  attachStdioTransport,
  type JsonRpcResponse,
  type ToolCallResult,
} from "../src/index.js";

interface RecordedRequest {
  method: string;
  url: string;
  auth: string | undefined;
  body: string;
}

describe("@voxell/forge-mcp v0.4.0 server", () => {
  let httpServer: http.Server;
  let baseUrl = "";
  const calls: RecordedRequest[] = [];
  let nextStatus = 200;
  let nextResponse: unknown = { ok: true };

  before(async () => {
    httpServer = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c: Buffer | string) => {
        chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
      });
      req.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        calls.push({
          method: req.method || "GET",
          url: req.url || "/",
          auth: req.headers.authorization,
          body: raw,
        });
        res.writeHead(nextStatus, { "Content-Type": "application/json" });
        res.end(JSON.stringify(nextResponse));
      });
    });
    await new Promise<void>((resolve) => {
      httpServer.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = httpServer.address();
    assert(addr && typeof addr === "object");
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      httpServer.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it("exposes keyless starter surface + unlock_dashboard (and opt-in embed tools when requested)", async () => {
    const server = new ForgeMCPServer(
      new ForgeClient({ apiKey: "", baseUrl, disableGrantStore: true }),
    );

    const init = await server.handleMessage({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-03-26" },
    });
    assert(init && !init.error);
    assert.deepEqual((init.result as { serverInfo: unknown }).serverInfo, {
      name: SERVER_NAME,
      version: SERVER_VERSION,
    });
    assert.deepEqual((init.result as { capabilities: unknown }).capabilities, {
      tools: { listChanged: true },
    });

    const list = await server.handleMessage({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
    });
    assert(list && !list.error);
    const listed = (list.result as { tools: typeof TOOLS }).tools;
    assert.deepEqual(
      listed.map((t) => t.name),
      [
        "resolve_library_id",
        "query_verified_docs",
        "search_verified_docs",
        "ask_cited_answer",
        "forge_xray_audit",
        "unlock_dashboard",
      ],
    );

    const withEmbed = new ForgeMCPServer(
      new ForgeClient({ apiKey: "", baseUrl, disableGrantStore: true }),
      {
        includeEmbedTools: true,
      },
    );
    const listAll = await withEmbed.handleMessage({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/list",
    });
    const allNames = ((listAll?.result as { tools: typeof TOOLS }).tools ?? []).map((t) => t.name);
    assert.ok(allNames.includes("embed"));
    assert.ok(allNames.includes("list_models_and_spaces"));
  });

  it("rejects schema-invalid tool calls with isError: true naming the invalid argument", async () => {
    calls.length = 0;
    const server = new ForgeMCPServer(new ForgeClient({ apiKey: "", baseUrl }), {
      includeEmbedTools: true,
    });

    const badCases: Array<{ name: string; arguments: unknown; match: RegExp }> = [
      { name: "resolve_library_id", arguments: { unknown_key: "x" }, match: /unknown_key/ },
      { name: "resolve_library_id", arguments: { query: 123 }, match: /query/ },
      { name: "resolve_library_id", arguments: { query: "   " }, match: /query/ },
      { name: "search_verified_docs", arguments: {}, match: /query/ },
      { name: "search_verified_docs", arguments: { query: "ok", top_k: 99 }, match: /top_k/ },
      { name: "search_verified_docs", arguments: { query: "ok", top_k: "5" }, match: /top_k/ },
      { name: "search_verified_docs", arguments: { query: "ok", corpus: 42 }, match: /corpus/ },
      { name: "search_verified_docs", arguments: "not-an-object", match: /expected a JSON object/ },
      { name: "search_verified_docs", arguments: ["arr"], match: /expected a JSON object/ },
      { name: "forge_xray_audit", arguments: { documents: [] }, match: /documents/ },
      { name: "forge_xray_audit", arguments: { documents: [{ url: "http://insecure.local" }] }, match: /https/ },
      { name: "forge_xray_audit", arguments: { documents: [{ name: "a.md", text: "ok", extra: 1 }] }, match: /extra/ },
      { name: "list_models_and_spaces", arguments: { extra: true }, match: /extra/ },
    ];

    for (const [idx, c] of badCases.entries()) {
      const resp = await server.handleMessage({
        jsonrpc: "2.0",
        id: 100 + idx,
        method: "tools/call",
        params: { name: c.name, arguments: c.arguments } as Record<string, unknown>,
      });
      assert(resp && !resp.error, `case ${idx} (${c.name}) returned JSON-RPC error instead of tool result`);
      const res = resp.result as ToolCallResult;
      assert.equal(res.isError, true, `case ${idx} (${c.name}) did not set isError: true`);
      assert.match(res.content[0].text, c.match);
    }
    assert.equal(calls.length, 0, "no network call may occur on schema-invalid input");
  });

  it("executes keyless forge_xray_audit with zero API key", async () => {
    calls.length = 0;
    nextStatus = 200;
    nextResponse = {
      claim_id: "claim_abc123456789",
      claim_url: "https://dash.voxell.ai/claim/claim_abc123456789",
      documents_indexed: 2,
      chunks_scored: 2,
      rag_readiness_score: 74,
      grade: "C",
      geo_score: 68,
      total_findings: 1,
      free_findings: [
        {
          kind: "contradiction",
          severity: "critical",
          doc_title: "sla-2025.md",
          chunk_index: 0,
          issue: "Active factual contradiction on incident:hours.",
          fix: "Reconcile SLA hours across runbooks.",
        },
      ],
    };

    const keyless = new ForgeMCPServer(new ForgeClient({ apiKey: "", baseUrl }));
    const xray = await keyless.handleMessage({
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: {
        name: "forge_xray_audit",
        arguments: {
          documents: [
            { name: "sla-2025.md", text: "P1 incident response target is 4 hours." },
            { name: "sla-2026.md", text: "P1 incident response target is 1 hours." },
          ],
        },
      },
    });
    assert(xray && !xray.error);
    assert.equal(calls[0].url, "/api/v1/agent/xray");
    assert.equal(calls[0].auth, undefined);
    const xRes = xray.result as ToolCallResult;
    assert.match(xRes.content[0].text, /CONTRADICTION/);
    assert.match(xRes.content[0].text, /claim_abc123456789/);
    assert.equal(xRes.structuredContent?.claim_url, "https://dash.voxell.ai/claim/claim_abc123456789");
  });

  it("defaults keyless search_verified_docs and ask_cited_answer to nasa_technical_reports and maps Space aliases", async () => {
    calls.length = 0;
    nextStatus = 200;
    nextResponse = {
      jsonrpc: "2.0",
      id: 1,
      result: {
        content: [{ type: "text", text: `### Verified Passages (1)\n\n[1] **Viking**\n> Landed safely.\n\n${PROVENANCE_FOOTER}` }],
        structuredContent: { count: 1 },
      },
    };

    const keyless = new ForgeMCPServer(new ForgeClient({ apiKey: "", baseUrl }));
    const defSearch = await keyless.handleMessage({
      jsonrpc: "2.0",
      id: 20,
      method: "tools/call",
      params: {
        name: "search_verified_docs",
        arguments: { query: "Viking lander" },
      },
    });
    assert(defSearch && !defSearch.error);
    assert.equal(calls[0].url, "/s/nasa_technical_reports/mcp");
    assert.equal(calls[0].auth, undefined);

    const secSearch = await keyless.handleMessage({
      jsonrpc: "2.0",
      id: 21,
      method: "tools/call",
      params: {
        name: "ask_cited_answer",
        arguments: { space: "sec-edgar", query: "What is Baker Hughes segment revenue?" },
      },
    });
    assert(secSearch && !secSearch.error);
    assert.equal(calls[1].url, "/s/sec_edgar_filings/mcp");

    const privAttempt = await keyless.handleMessage({
      jsonrpc: "2.0",
      id: 22,
      method: "tools/call",
      params: {
        name: "search_verified_docs",
        arguments: { corpus: "internal_kb", query: "roadmap" },
      },
    });
    assert(privAttempt);
    const privRes = privAttempt.result as ToolCallResult;
    assert.equal(privRes.isError, true);
    assert.match(privRes.content[0].text, /FORGE_API_KEY is not set/);
    assert.equal(calls.length, 2);
  });

  it("queries private corpora, supports opt-in embed tools, and surfaces HTTP 402 claim_url", async () => {
    calls.length = 0;
    const authed = new ForgeMCPServer(new ForgeClient({ apiKey: "vf_sk_test", baseUrl }), {
      includeEmbedTools: true,
    });

    nextStatus = 200;
    nextResponse = {
      answer: "Forge Local runs in under 14 GB VRAM on a single 24 GB GPU [1].",
      chunks: [
        {
          doc_id: "vpc_spec",
          doc_name: "vpc-architecture.md",
          chunk_index: 0,
          score: 0.942,
          text: "Forge Local deploys on a single 24 GB GPU with < 14 GB VRAM footprint.",
          vqs: 95,
        },
      ],
    };
    const ask = await authed.handleMessage({
      jsonrpc: "2.0",
      id: 30,
      method: "tools/call",
      params: {
        name: "ask_cited_answer",
        arguments: { corpus: "arch_docs", query: "What is the GPU footprint?" },
      },
    });
    assert(ask && !ask.error);
    assert.equal(calls[0].url, "/v1/answers/arch_docs/query");
    assert.equal(calls[0].auth, "Bearer vf_sk_test");

    nextResponse = {
      embeddings: [[0.5, -0.5, 0.5, -0.5]],
      tokens: 4,
      dim: 4,
      latency_ms: 3,
    };
    const emb = await authed.handleMessage({
      jsonrpc: "2.0",
      id: 31,
      method: "tools/call",
      params: {
        name: "embed",
        arguments: { input: "hello forge", model: "pro", dim: 4, input_type: "query" },
      },
    });
    assert(emb && !emb.error);
    assert.equal(calls[1].url, "/v1/embed");
    const embRes = emb.result as ToolCallResult;
    assert.equal(embRes.structuredContent?.model, "pro");

    nextStatus = 402;
    nextResponse = {
      error: "Monthly cited-answer cap reached",
      claim_url: "https://dash.voxell.ai/claim/claim_pay402",
      checkout_url: "https://dash.voxell.ai/billing/quick-checkout?token=test",
    };
    const pay = await authed.handleMessage({
      jsonrpc: "2.0",
      id: 33,
      method: "tools/call",
      params: {
        name: "ask_cited_answer",
        arguments: { corpus: "arch_docs", query: "over cap" },
      },
    });
    assert(pay);
    const payRes = pay.result as ToolCallResult;
    assert.equal(payRes.isError, true);
    assert.equal(payRes.structuredContent?.status, 402);
  });

  it("streams newline-delimited JSON-RPC over stdio", async () => {
    const server = new ForgeMCPServer(new ForgeClient({ apiKey: "", baseUrl }));
    const input = new PassThrough();
    const output = new PassThrough();
    attachStdioTransport(server, input, output);

    const chunks: string[] = [];
    output.setEncoding("utf8");
    output.on("data", (c: string) => chunks.push(c));

    input.write(JSON.stringify({ jsonrpc: "2.0", id: 77, method: "ping" }) + "\n");
    input.end();

    await new Promise((r) => setTimeout(r, 30));
    const parsed = JSON.parse(chunks.join("").trim()) as JsonRpcResponse;
    assert.equal(parsed.id, 77);
    assert.deepEqual(parsed.result, {});
  });
});
