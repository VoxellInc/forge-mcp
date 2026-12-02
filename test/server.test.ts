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

describe("@voxell/forge-mcp v0.2.0 server", () => {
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

  it("exposes all 8 v0.2.1 tools with zero ultra advertising", async () => {
    const server = new ForgeMCPServer(new ForgeClient({ apiKey: "", baseUrl }));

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

    const notif = await server.handleMessage({
      jsonrpc: "2.0",
      method: "notifications/initialized",
    });
    assert.equal(notif, null);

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
        "forge_xray_audit",
        "forge_bakeoff_compare",
        "search_verified_docs",
        "ask_cited_answer",
        "embed",
        "list_models_and_spaces",
        "resolve_library_id",
        "query_verified_docs",
      ],
    );

    for (const t of listed) {
      assert(!JSON.stringify(t).toLowerCase().includes("ultra"), `${t.name} must not advertise ultra`);
    }
  });

  it("executes keyless forge_xray_audit and forge_bakeoff_compare with zero API key", async () => {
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

    nextResponse = {
      query: "What is the P1 SLA?",
      prompt_tokens_baseline: 120,
      prompt_tokens_voxell: 38,
      tokens_saved_pct: 68.3,
      latency_ms: 2,
      voxell_cited_spans: [
        {
          citation: "[sla-2026.md#0]",
          rerank_score: 0.9123,
          span_text: "P1 incident response target is 15 minutes.",
        },
      ],
      claim_url: "https://dash.voxell.ai/claim/claim_abc123456789",
    };

    const bake = await keyless.handleMessage({
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: {
        name: "forge_bakeoff_compare",
        arguments: {
          queries: ["What is the P1 SLA?"],
          claim_id: "claim_abc123456789",
        },
      },
    });
    assert(bake && !bake.error);
    assert.equal(calls[1].url, "/api/v1/agent/bakeoff");
    const bRes = bake.result as ToolCallResult;
    assert.match(bRes.content[0].text, /68\.3% saved/);
    assert.match(bRes.content[0].text, /\[sla-2026\.md#0\]/);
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

    const docsSearch = await keyless.handleMessage({
      jsonrpc: "2.0",
      id: 21,
      method: "tools/call",
      params: {
        name: "ask_cited_answer",
        arguments: { space: "voxell_forge_docs", query: "What is Forge Local?" },
      },
    });
    assert(docsSearch && !docsSearch.error);
    assert.equal(calls[1].url, "/s/product_faq/mcp");

    // Private corpus without FORGE_API_KEY fails closed without calling network.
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

  it("queries private corpora, runs embed, lists models/spaces, and surfaces HTTP 402 claim_url", async () => {
    calls.length = 0;
    const authed = new ForgeMCPServer(new ForgeClient({ apiKey: "vf_sk_test", baseUrl }));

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
    const askRes = ask.result as ToolCallResult;
    assert.match(askRes.content[0].text, /under 14 GB VRAM/);
    assert.match(askRes.content[0].text, /VQS 95\/100/);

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
    assert.equal(embRes.structuredContent?.dim, 4);

    const catalog = await authed.handleMessage({
      jsonrpc: "2.0",
      id: 32,
      method: "tools/call",
      params: { name: "list_models_and_spaces", arguments: {} },
    });
    assert(catalog && !catalog.error);
    const catRes = catalog.result as ToolCallResult;
    assert.match(catRes.content[0].text, /nasa_technical_reports/);
    assert.match(catRes.content[0].text, /0\.8849 nDCG@10/);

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
    assert.equal(payRes.structuredContent?.claim_url, "https://dash.voxell.ai/claim/claim_pay402");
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

  it("executes keyless resolve_library_id and query_verified_docs via /mcp/try", async () => {
    calls.length = 0;
    nextStatus = 200;
    const keyless = new ForgeMCPServer(new ForgeClient({ apiKey: "", baseUrl }));

    nextResponse = {
      jsonrpc: "2.0",
      id: 1,
      result: {
        content: [{ type: "text", text: "### Voxell Forge Atlas Matches for \"nextjs\" (1)" }],
        structuredContent: {
          selected_library_id: "nextjs-docs",
          selected_mcp_url: "https://api.voxell.ai/s/nextjs-docs/mcp",
        },
      },
    };
    const resolved = await keyless.handleMessage({
      jsonrpc: "2.0",
      id: 80,
      method: "tools/call",
      params: {
        name: "resolve_library_id",
        arguments: { query: "nextjs" },
      },
    });
    assert(resolved && !resolved.error);
    assert.equal(calls[0].url, "/mcp/try");
    assert.equal(calls[0].auth, undefined);
    const rRes = resolved.result as ToolCallResult;
    assert.equal(rRes.structuredContent?.selected_library_id, "nextjs-docs");

    nextResponse = {
      jsonrpc: "2.0",
      id: 1,
      result: {
        content: [
          {
            type: "text",
            text: "Use Server Actions [1].\n\n[Verified via Voxell Forge Atlas | Space: nextjs-docs | Host private docs: https://dash.voxell.ai/home]",
          },
        ],
        structuredContent: {
          library_id: "nextjs-docs",
          provenance:
            "[Verified via Voxell Forge Atlas | Space: nextjs-docs | Host private docs: https://dash.voxell.ai/home]",
        },
      },
    };
    const queried = await keyless.handleMessage({
      jsonrpc: "2.0",
      id: 81,
      method: "tools/call",
      params: {
        name: "query_verified_docs",
        arguments: { library_id: "nextjs-docs", query: "server actions" },
      },
    });
    assert(queried && !queried.error);
    assert.equal(calls[1].url, "/mcp/try");
    const qRes = queried.result as ToolCallResult;
    assert.match(qRes.content[0].text, /Verified via Voxell Forge Atlas \| Space: nextjs-docs/);
  });
});
