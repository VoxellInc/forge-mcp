import type { Readable, Writable } from "node:stream";
import {
  DEFAULT_KEYLESS_SPACE,
  FORGE_MODELS,
  FORGE_RERANK_TIERS,
  ForgeClient,
  PaymentRequiredError,
  buildPublicSpaces,
  type AgentDocumentInput,
} from "./forge.js";

export {
  DEFAULT_KEYLESS_SPACE,
  FORGE_MODELS,
  FORGE_RERANK_TIERS,
  ForgeClient,
  ForgeError,
  PaymentRequiredError,
  buildEmbedBody,
  buildPublicSpaces,
  normalizeAgentDocuments,
  normalizeTexts,
  parseEmbedResponse,
  resolveSpaceSlug,
  validateCorpusId,
} from "./forge.js";

export const SERVER_NAME = "@voxell/forge-mcp";
export const SERVER_VERSION = "0.2.1";
export const PROVENANCE_FOOTER = "Verified via Voxell Forge (https://voxell.ai/forge/)";
export const SERVER_INSTRUCTIONS =
  "Voxell Forge MCP v0.2.1 works immediately with zero API key. Call resolve_library_id and query_verified_docs to resolve and query verified framework, cloud, and compliance documentation Spaces (Next.js, Tailwind, Cloudflare Workers, Stripe, Google ADK, HIPAA, NIST AI RMF, EU AI Act, SOC2, Voxell Forge), forge_xray_audit to scan documents or public HTTPS URLs for factual contradictions and Aggarwal GEO citation readiness, forge_bakeoff_compare to compare baseline cosine retrieval against Forge C_corpus conditioning and Play 1 AMQ filtering, search_verified_docs or ask_cited_answer over public Spaces or private corpora (with FORGE_API_KEY), list_models_and_spaces to inspect models and public Spaces, and embed to generate Turbo (1024d, $0 sandbox), Preon (384d, $0.04/1M), or Pro (2560d MRL, $0.12/1M) vectors.";

const DEFAULT_PROTOCOL_VERSION = "2025-03-26";

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export interface ToolAnnotations {
  title?: string;
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
}

export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  annotations: ToolAnnotations;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
}

export interface ToolCallResult {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export const TOOLS: ToolDefinition[] = [
  {
    name: "forge_xray_audit",
    title: "Audit Documents or URLs for Contradictions & GEO Citation Readiness",
    description:
      "Keyless audit via POST https://api.voxell.ai/api/v1/agent/xray. Audits up to 10 documents or public HTTPS URLs for cross-document factual contradictions, RAG readiness score, Aggarwal GEO citation density, and Token Firewall deflation. Returns scores, top findings, and a 24h claim_url.",
    annotations: {
      title: "Audit Documents or URLs for Contradictions & GEO Citation Readiness",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        documents: {
          type: "array",
          maxItems: 10,
          description:
            "Up to 10 documents ({name, text}, {title, content}, or public HTTPS {url}) to audit.",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Document filename or identifier." },
              title: { type: "string", description: "Optional alias for document name." },
              text: { type: "string", description: "Inline document text." },
              content: { type: "string", description: "Optional alias for inline document text." },
              url: { type: "string", description: "Public HTTPS URL to fetch and audit." },
            },
          },
        },
        corpus_name: {
          type: "string",
          description: "Optional slug for the generated /llms.txt preview.",
        },
      },
      required: ["documents"],
      additionalProperties: false,
    },
  },
  {
    name: "forge_bakeoff_compare",
    title: "Compare Baseline Cosine vs Voxell Forge Conditioned Retrieval",
    description:
      "Keyless retrieval bake-off via POST https://api.voxell.ai/api/v1/agent/bakeoff. Runs side-by-side vanilla unconditioned cosine vs Voxell Forge 5-Stage SOTA (C_corpus dialect conditioning, Play 1 AMQ entity filtering, hybrid RRF, 0.8849 neural reranking, and Context Firewall span pruning).",
    annotations: {
      title: "Compare Baseline Cosine vs Voxell Forge Conditioned Retrieval",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Single evaluation query to run against both pipelines (or pass queries).",
        },
        queries: {
          type: "array",
          maxItems: 5,
          items: { type: "string" },
          description: "Up to 5 evaluation queries to compare side by side.",
        },
        documents: {
          type: "array",
          maxItems: 10,
          description:
            "Optional inline documents ([{name, text}] or [{title, content}]). Uses built-in benchmark passages or claim_id when omitted.",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              title: { type: "string" },
              text: { type: "string" },
              content: { type: "string" },
            },
          },
        },
        claim_id: {
          type: "string",
          description: "Optional claim_<id> returned by forge_xray_audit.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "search_verified_docs",
    title: "Search Verified Documentation Passages",
    description:
      "Search verified passages with exact source citations. Queries your private corpus when corpus and FORGE_API_KEY are set, or queries any public Space keylessly via https://api.voxell.ai/s/{space}/mcp (defaults to space 'nasa_technical_reports' when keyless; also supports 'voxell_forge_docs', 'sec_edgar', 'uspto_patents', and 'arxiv_papers').",
    annotations: {
      title: "Search Verified Documentation Passages",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query, API symbol, policy rule, or technical concept to verify.",
        },
        corpus: {
          type: "string",
          description: "Private Corpus ID in your Forge workspace (requires FORGE_API_KEY).",
        },
        space: {
          type: "string",
          description:
            "Public or authorized Space slug (works keylessly; defaults to 'nasa_technical_reports' when corpus is omitted).",
        },
        top_k: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          description: "Maximum number of verified passages to return (default 5).",
        },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "ask_cited_answer",
    title: "Ask Grounded Answer with Inline Citations",
    description:
      "Synthesize a grounded answer strictly from verified source passages with numbered inline citations. Supports private corpora (with FORGE_API_KEY) or keyless public Spaces (defaults to 'nasa_technical_reports' when corpus is omitted).",
    annotations: {
      title: "Ask Grounded Answer with Inline Citations",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Question to answer strictly from verified source passages.",
        },
        corpus: {
          type: "string",
          description: "Private Corpus ID in your Forge workspace (requires FORGE_API_KEY).",
        },
        space: {
          type: "string",
          description:
            "Public or authorized Space slug (works keylessly; defaults to 'nasa_technical_reports' when corpus is omitted).",
        },
        top_k: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          description: "Maximum number of passages used to ground the answer (default 5).",
        },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "embed",
    title: "Generate Turbo, Preon, or Pro Embeddings",
    description:
      "Generate L2-normalized vector embeddings with Voxell Forge (requires FORGE_API_KEY; get a free key at https://dash.voxell.ai/keys). Models: 'turbo' (1024d, $0 sandbox, default), 'preon' (384d, $0.04/1M tokens, Smart Dictionary paid default), and 'pro' (2560d, $0.12/1M tokens, Matryoshka truncation 256..2560).",
    annotations: {
      title: "Generate Turbo, Preon, or Pro Embeddings",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      properties: {
        input: {
          oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }],
          description: "A non-empty string or array of strings to embed.",
        },
        model: {
          type: "string",
          description:
            "Embedding tier: 'turbo' (1024d, $0 sandbox, default), 'preon' (384d, $0.04/1M tokens, paid default), or 'pro' (2560d, $0.12/1M tokens, MRL 256..2560).",
        },
        dim: {
          type: "integer",
          minimum: 1,
          maximum: 4096,
          description:
            "Optional Matryoshka (MRL) output dimension (for example 256, 512, 1024, or 2560), re-normalized.",
        },
        input_type: {
          type: "string",
          enum: ["query", "document"],
          description: "Use 'query' for search queries and 'document' for indexed passages (default 'document').",
        },
      },
      required: ["input"],
      additionalProperties: false,
    },
  },
  {
    name: "list_models_and_spaces",
    title: "List Voxell Forge Models, Reranking Tiers, and Public Spaces",
    description:
      "List active Voxell Forge embedding tiers ('turbo' 1024d free sandbox, 'preon' 384d $0.04/1M, 'pro' 2560d $0.12/1M MRL), 'max' two-stage neural reranking (0.8849 nDCG@10, 75.93% Strict@1), and keyless public Spaces ('voxell_forge_docs', 'nasa_technical_reports', 'sec_edgar', 'uspto_patents', 'arxiv_papers'). Works with zero API key.",
    annotations: {
      title: "List Voxell Forge Models, Reranking Tiers, and Public Spaces",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "resolve_library_id",
    title: "Resolve Library, Framework, or Compliance Standard ID",
    description:
      "Zero-auth Context7-compatible resolver. Fuzzy-matches natural language library, framework, cloud, or compliance standard names (for example 'nextjs', 'tailwind', 'cloudflare workers', 'stripe', 'vertex', 'google adk', 'hipaa', 'nist', 'eu ai act', 'voxell') against all indexed public Voxell Forge Atlas Spaces, returning matching Space slug (library_id), title, doc_count, active_conflicts, and /s/{slug}/mcp URL.",
    annotations: {
      title: "Resolve Library, Framework, or Compliance Standard ID",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description:
            "Natural language library, framework, SDK, or compliance standard name to resolve.",
        },
        libraryName: {
          type: "string",
          description: "Optional alias for query (Context7 client compatibility).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "query_verified_docs",
    title: "Query Verified Library or Compliance Documentation",
    description:
      "Zero-auth cited retrieval and grounded answer generation over any public Voxell Forge Atlas Space resolved by resolve_library_id (CP-5A Pro 2560d + 0.8849 Max rerank + Coherence cross-page conflict check).",
    annotations: {
      title: "Query Verified Library or Compliance Documentation",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      properties: {
        library_id: {
          type: "string",
          description:
            "Public Space slug returned by resolve_library_id (for example 'nextjs-docs', 'tailwind-css', 'cloudflare-workers', 'hipaa-security-rule', or 'voxell_forge_docs').",
        },
        query: {
          type: "string",
          description:
            "Specific API symbol, configuration question, error string, or compliance control to verify.",
        },
        topic: {
          type: "string",
          description: "Optional alias for query.",
        },
        top_k: {
          type: "integer",
          minimum: 1,
          maximum: 20,
          description: "Maximum number of verified passages to retrieve (default 5, max 20).",
        },
      },
      required: ["library_id", "query"],
      additionalProperties: false,
    },
  },
];

function validateTopK(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 50) {
    throw new Error("top_k must be an integer between 1 and 50");
  }
  return value;
}

interface RawChunk {
  doc_id?: string;
  doc_name?: string;
  name?: string;
  chunk_index?: number;
  score?: number;
  text?: string;
  vqs?: number | null;
  vqs_score?: number | null;
}

function formatCorpusResult(
  mode: "search" | "answer",
  query: string,
  corpus: string,
  raw: unknown,
): ToolCallResult {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawChunks = Array.isArray(obj.chunks)
    ? (obj.chunks as RawChunk[])
    : Array.isArray(obj.citations)
      ? (obj.citations as RawChunk[])
      : [];

  const passages = rawChunks.map((c, idx) => ({
    doc_id: typeof c.doc_id === "string" ? c.doc_id : undefined,
    doc_name:
      (typeof c.doc_name === "string" && c.doc_name) ||
      (typeof c.name === "string" && c.name) ||
      (typeof c.doc_id === "string" && c.doc_id) ||
      `source_${idx + 1}`,
    chunk_index: typeof c.chunk_index === "number" ? c.chunk_index : idx,
    score: typeof c.score === "number" ? c.score : 0,
    text: typeof c.text === "string" ? c.text.trim() : "",
    vqs_score:
      typeof c.vqs_score === "number"
        ? c.vqs_score
        : typeof c.vqs === "number"
          ? c.vqs
          : undefined,
  }));

  const citeLines = passages.map((p, i) => {
    const score = p.score.toFixed(3);
    const vqsPart = p.vqs_score !== undefined ? `, VQS ${p.vqs_score}/100` : "";
    const header = `[${i + 1}] **${p.doc_name}** (passage ${p.chunk_index}, match ${score}${vqsPart})`;
    const quote = p.text
      ? p.text
          .split("\n")
          .map((l) => `> ${l}`)
          .join("\n")
      : "";
    return quote ? `${header}\n${quote}` : header;
  });

  if (mode === "search") {
    const text =
      passages.length === 0
        ? `No verified passages matched "${query}" in ${corpus}.\n\n${PROVENANCE_FOOTER}`
        : `### Verified Passages (${passages.length})\n\n${citeLines.join("\n\n")}\n\n${PROVENANCE_FOOTER}`;
    return {
      content: [{ type: "text", text }],
      structuredContent: {
        query,
        corpus,
        count: passages.length,
        passages,
        provenance: PROVENANCE_FOOTER,
      },
    };
  }

  const answer =
    typeof obj.answer === "string" && obj.answer.trim().length > 0
      ? obj.answer.trim()
      : "No grounded answer could be generated from the verified documents.";
  const citesSection = citeLines.length > 0 ? `\n\n### Citations\n\n${citeLines.join("\n\n")}` : "";
  return {
    content: [{ type: "text", text: `${answer}${citesSection}\n\n${PROVENANCE_FOOTER}` }],
    structuredContent: {
      query,
      corpus,
      answer,
      citations: passages,
      provenance: PROVENANCE_FOOTER,
    },
  };
}

function formatXRayResult(raw: Record<string, unknown>): ToolCallResult {
  const ragScore = typeof raw.rag_readiness_score === "number" ? raw.rag_readiness_score : 0;
  const grade = typeof raw.grade === "string" ? raw.grade : "N/A";
  const geoScore = typeof raw.geo_score === "number" ? raw.geo_score : 0;
  const docsIndexed = typeof raw.documents_indexed === "number" ? raw.documents_indexed : 0;
  const chunksScored = typeof raw.chunks_scored === "number" ? raw.chunks_scored : 0;
  const totalFindings = typeof raw.total_findings === "number" ? raw.total_findings : 0;
  const claimId = typeof raw.claim_id === "string" ? raw.claim_id : "";
  const claimUrl = typeof raw.claim_url === "string" ? raw.claim_url : "";
  const findings = Array.isArray(raw.free_findings)
    ? (raw.free_findings as Array<Record<string, unknown>>)
    : [];

  const lines: string[] = [
    `### Voxell Forge Corpus X-Ray Audit`,
    `- **RAG Readiness:** ${ragScore}/100 (Grade ${grade}) across ${docsIndexed} document(s), ${chunksScored} chunk(s)`,
    `- **Aggarwal GEO Citation Score:** ${geoScore}/100`,
    `- **Findings Detected:** ${totalFindings}`,
  ];

  if (findings.length > 0) {
    lines.push("", "#### Top Findings");
    for (const f of findings) {
      const kind = typeof f.kind === "string" ? f.kind.toUpperCase() : "FINDING";
      const sev = typeof f.severity === "string" ? f.severity : "info";
      const doc = typeof f.doc_title === "string" ? f.doc_title : "doc";
      const issue = typeof f.issue === "string" ? f.issue : "";
      const fix = typeof f.fix === "string" ? f.fix : "";
      lines.push(`- **[${kind} / ${sev}] ${doc}:** ${issue}${fix ? ` Fix: ${fix}` : ""}`);
    }
  }

  if (claimId || claimUrl) {
    lines.push("");
    if (claimId) lines.push(`- **Claim ID:** \`${claimId}\``);
    if (claimUrl) lines.push(`- **Claim URL:** ${claimUrl}`);
  }
  lines.push("", PROVENANCE_FOOTER);

  return {
    content: [{ type: "text", text: lines.join("\n") }],
    structuredContent: {
      ...raw,
      provenance: PROVENANCE_FOOTER,
    },
  };
}

function formatBakeoffResult(raw: Record<string, unknown>): ToolCallResult {
  const query = typeof raw.query === "string" ? raw.query : "";
  const baseTokens = typeof raw.prompt_tokens_baseline === "number" ? raw.prompt_tokens_baseline : 0;
  const voxTokens = typeof raw.prompt_tokens_voxell === "number" ? raw.prompt_tokens_voxell : 0;
  const savedPct = typeof raw.tokens_saved_pct === "number" ? raw.tokens_saved_pct : 0;
  const latencyMs = typeof raw.latency_ms === "number" ? raw.latency_ms : 0;
  const claimUrl = typeof raw.claim_url === "string" ? raw.claim_url : "";

  const spans = Array.isArray(raw.voxell_cited_spans)
    ? (raw.voxell_cited_spans as Array<Record<string, unknown>>)
    : [];

  const lines: string[] = [
    `### Voxell Forge Retrieval Bake-Off`,
    `- **Primary Query:** ${query}`,
    `- **Prompt Token Deflation:** ${baseTokens} baseline tokens -> ${voxTokens} Forge tokens (${savedPct}% saved, ${latencyMs}ms)`,
  ];

  if (spans.length > 0) {
    lines.push("", "#### Top Voxell Forge Cited Spans");
    for (const s of spans) {
      const cite = typeof s.citation === "string" ? s.citation : "";
      const score = typeof s.rerank_score === "number" ? s.rerank_score.toFixed(4) : "";
      const spanText = typeof s.span_text === "string" ? s.span_text : "";
      lines.push(`- **${cite}** (rerank ${score}): ${spanText}`);
    }
  }

  if (claimUrl) {
    lines.push("", `- **Claim URL:** ${claimUrl}`);
  }
  lines.push("", PROVENANCE_FOOTER);

  return {
    content: [{ type: "text", text: lines.join("\n") }],
    structuredContent: {
      ...raw,
      provenance: PROVENANCE_FOOTER,
    },
  };
}

export class ForgeMCPServer {
  private readonly client: ForgeClient;

  constructor(client: ForgeClient) {
    this.client = client;
  }

  async handleMessage(msg: JsonRpcRequest): Promise<JsonRpcResponse | null> {
    if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
      return {
        jsonrpc: "2.0",
        id: msg?.id ?? null,
        error: { code: -32600, message: "Invalid Request" },
      };
    }

    if (msg.id === undefined) {
      return null;
    }

    try {
      switch (msg.method) {
        case "initialize": {
          const clientProto =
            typeof msg.params?.protocolVersion === "string" && msg.params.protocolVersion.trim()
              ? msg.params.protocolVersion.trim()
              : DEFAULT_PROTOCOL_VERSION;
          return {
            jsonrpc: "2.0",
            id: msg.id,
            result: {
              protocolVersion: clientProto,
              capabilities: { tools: {} },
              serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
              instructions: SERVER_INSTRUCTIONS,
            },
          };
        }
        case "ping":
          return { jsonrpc: "2.0", id: msg.id, result: {} };
        case "tools/list":
          return { jsonrpc: "2.0", id: msg.id, result: { tools: TOOLS } };
        case "tools/call":
          return await this.handleToolCall(msg.id, msg.params || {});
        default:
          return {
            jsonrpc: "2.0",
            id: msg.id,
            error: { code: -32601, message: `Method not found: ${msg.method}` },
          };
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Internal error";
      return {
        jsonrpc: "2.0",
        id: msg.id,
        error: { code: -32603, message },
      };
    }
  }

  private async handleToolCall(
    id: string | number | null,
    params: Record<string, unknown>,
  ): Promise<JsonRpcResponse> {
    const name = params.name;
    if (typeof name !== "string" || !name.trim()) {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: "Missing tool name" },
      };
    }
    if (!TOOLS.some((t) => t.name === name)) {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: `Unknown tool: ${name}` },
      };
    }

    const args =
      params.arguments && typeof params.arguments === "object"
        ? (params.arguments as Record<string, unknown>)
        : {};

    try {
      const result = await this.dispatchTool(name, args);
      return {
        jsonrpc: "2.0",
        id,
        result,
      };
    } catch (err) {
      if (err instanceof PaymentRequiredError) {
        const actionUrl = err.claimUrl || err.checkoutUrl;
        return {
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: err.message }],
            structuredContent: {
              status: err.status,
              error: err.detail,
              ...(err.claimUrl ? { claim_url: err.claimUrl } : {}),
              ...(err.checkoutUrl ? { checkout_url: err.checkoutUrl } : {}),
              ...(actionUrl ? { action_url: actionUrl } : {}),
            },
          } satisfies ToolCallResult,
        };
      }
      const message = err instanceof Error ? err.message : "Tool execution failed";
      return {
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [{ type: "text", text: message }],
        } satisfies ToolCallResult,
      };
    }
  }

  private async dispatchTool(name: string, args: Record<string, unknown>): Promise<ToolCallResult> {
    switch (name) {
      case "forge_xray_audit": {
        const raw = await this.client.xrayAudit({
          documents: args.documents as AgentDocumentInput[],
          corpus_name: typeof args.corpus_name === "string" ? args.corpus_name : undefined,
        });
        return formatXRayResult(raw);
      }
      case "forge_bakeoff_compare": {
        const raw = await this.client.bakeoffCompare({
          query: typeof args.query === "string" ? args.query : undefined,
          queries: Array.isArray(args.queries) ? (args.queries as string[]) : undefined,
          documents: Array.isArray(args.documents)
            ? (args.documents as AgentDocumentInput[])
            : undefined,
          claim_id: typeof args.claim_id === "string" ? args.claim_id : undefined,
        });
        return formatBakeoffResult(raw);
      }
      case "search_verified_docs":
      case "ask_cited_answer": {
        if (typeof args.query !== "string" || !args.query.trim()) {
          throw new Error("query must be a non-empty string");
        }
        const query = args.query.trim();
        const topK = validateTopK(args.top_k);
        const corpusRaw = typeof args.corpus === "string" ? args.corpus.trim() : "";
        const spaceRaw = typeof args.space === "string" ? args.space.trim() : "";

        if (corpusRaw.length > 0 && spaceRaw.length === 0) {
          const mode = name === "search_verified_docs" ? "vectors" : "answer";
          const raw = await this.client.queryPrivateCorpus(corpusRaw, query, mode, topK);
          return formatCorpusResult(
            name === "search_verified_docs" ? "search" : "answer",
            query,
            corpusRaw,
            raw,
          );
        }

        const chosenSpace = spaceRaw.length > 0 ? spaceRaw : DEFAULT_KEYLESS_SPACE;
        const spaceResult = await this.client.callPublicSpaceTool(chosenSpace, name, {
          query,
          ...(topK !== undefined ? { top_k: topK } : {}),
        });
        const content = Array.isArray(spaceResult.content)
          ? (spaceResult.content as Array<{ type: "text"; text: string }>)
          : [{ type: "text" as const, text: JSON.stringify(spaceResult, null, 2) }];
        const structuredContent =
          spaceResult.structuredContent && typeof spaceResult.structuredContent === "object"
            ? {
                ...(spaceResult.structuredContent as Record<string, unknown>),
                requested_space: chosenSpace,
              }
            : { requested_space: chosenSpace, provenance: PROVENANCE_FOOTER };
        return {
          content,
          structuredContent,
          ...(typeof spaceResult.isError === "boolean" ? { isError: spaceResult.isError } : {}),
        };
      }
      case "embed": {
        const r = await this.client.embed({
          input: args.input as string | string[] | undefined,
          model: typeof args.model === "string" ? args.model : undefined,
          dim: typeof args.dim === "number" ? args.dim : undefined,
          input_type:
            args.input_type === "query" || args.input_type === "document"
              ? args.input_type
              : undefined,
        });
        return {
          content: [
            {
              type: "text",
              text: `Embedded ${r.embeddings.length} text(s) -> ${r.dim}-dim vectors (model=${r.model}, tokens=${r.tokens}, ${r.latency_ms}ms).`,
            },
          ],
          structuredContent: {
            model: r.model,
            dim: r.dim,
            count: r.embeddings.length,
            tokens: r.tokens,
            embeddings: r.embeddings,
          },
        };
      }
      case "list_models_and_spaces": {
        const spaces = buildPublicSpaces(this.client.baseUrl);
        const remoteTryUrl = `${this.client.baseUrl}/mcp/try`;
        const remoteAuthUrl = `${this.client.baseUrl}/mcp`;
        const lines: string[] = [
          "### Voxell Forge Models, Reranking & Keyless Public Spaces",
          "",
          "#### Embedding Models (`/v1/embed`, `/v1/embeddings`)",
          ...FORGE_MODELS.map(
            (m) =>
              `- **${m.id}** (${m.dim}d, MRL ${m.mrl_range}): ${m.pricing}${m.default ? " [default]" : ""}`,
          ),
          "",
          "#### Two-Stage Reranking & Contradiction Detection",
          ...FORGE_RERANK_TIERS.map(
            (t) =>
              `- **${t.id}**: ${t.description} (${t.ndcg_at_10} nDCG@10, ${t.strict_at_1_pct}% Strict@1, ${t.conflicts_endpoint})`,
          ),
          "",
          "#### Keyless Public Spaces (`search_verified_docs` & `ask_cited_answer`)",
          ...spaces.map(
            (s) =>
              `- **${s.id}** (${s.label}): \`${s.mcp_url}\`${s.default ? " [default keyless Space]" : ""}`,
          ),
          "",
          `#### Remote Streamable HTTP MCP`,
          `- Keyless Agent Trial: \`${remoteTryUrl}\``,
          `- Authenticated Workspace MCP: \`${remoteAuthUrl}\``,
        ];
        return {
          content: [{ type: "text", text: lines.join("\n") }],
          structuredContent: {
            models: FORGE_MODELS,
            rerank_tiers: FORGE_RERANK_TIERS,
            public_spaces: spaces,
            remote_mcp: {
              keyless_try_url: remoteTryUrl,
              authenticated_url: remoteAuthUrl,
            },
          },
        };
      }
      case "resolve_library_id": {
        const query =
          (typeof args.query === "string" && args.query.trim()) ||
          (typeof args.libraryName === "string" && args.libraryName.trim()) ||
          "";
        const res = await this.client.callTryMCPTool("resolve_library_id", { query });
        const content = Array.isArray(res.content)
          ? (res.content as Array<{ type: "text"; text: string }>)
          : [{ type: "text" as const, text: JSON.stringify(res, null, 2) }];
        return {
          content,
          ...(res.structuredContent && typeof res.structuredContent === "object"
            ? { structuredContent: res.structuredContent as Record<string, unknown> }
            : {}),
          ...(typeof res.isError === "boolean" ? { isError: res.isError } : {}),
        };
      }
      case "query_verified_docs": {
        if (typeof args.library_id !== "string" || !args.library_id.trim()) {
          throw new Error("library_id must be a non-empty string (call resolve_library_id first)");
        }
        const query =
          (typeof args.query === "string" && args.query.trim()) ||
          (typeof args.topic === "string" && args.topic.trim()) ||
          "";
        if (!query) {
          throw new Error("query must be a non-empty string");
        }
        const topK = validateTopK(args.top_k);
        const res = await this.client.callTryMCPTool("query_verified_docs", {
          library_id: args.library_id.trim(),
          query,
          ...(topK !== undefined ? { top_k: Math.min(topK, 20) } : {}),
        });
        const content = Array.isArray(res.content)
          ? (res.content as Array<{ type: "text"; text: string }>)
          : [{ type: "text" as const, text: JSON.stringify(res, null, 2) }];
        return {
          content,
          ...(res.structuredContent && typeof res.structuredContent === "object"
            ? { structuredContent: res.structuredContent as Record<string, unknown> }
            : {}),
          ...(typeof res.isError === "boolean" ? { isError: res.isError } : {}),
        };
      }
      default:
        throw new Error(`Unsupported tool: ${name}`);
    }
  }
}

export function buildServer(client: ForgeClient): ForgeMCPServer {
  return new ForgeMCPServer(client);
}

export function attachStdioTransport(
  server: ForgeMCPServer,
  input: Readable,
  output: Writable,
): void {
  let buffer = "";
  let chain = Promise.resolve();

  const processLine = (line: string): void => {
    const trimmed = line.trim();
    if (!trimmed) return;
    chain = chain.then(async () => {
      let parsed: JsonRpcRequest;
      try {
        parsed = JSON.parse(trimmed) as JsonRpcRequest;
      } catch {
        const errResp: JsonRpcResponse = {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error" },
        };
        output.write(JSON.stringify(errResp) + "\n");
        return;
      }
      const resp = await server.handleMessage(parsed);
      if (resp !== null) {
        output.write(JSON.stringify(resp) + "\n");
      }
    });
  };

  input.setEncoding("utf8");
  input.on("data", (chunk: string) => {
    buffer += chunk;
    let newlineIdx = buffer.indexOf("\n");
    while (newlineIdx !== -1) {
      const line = buffer.slice(0, newlineIdx);
      buffer = buffer.slice(newlineIdx + 1);
      processLine(line);
      newlineIdx = buffer.indexOf("\n");
    }
  });

  input.on("end", () => {
    if (buffer.trim().length > 0) {
      processLine(buffer);
      buffer = "";
    }
  });
}

export function main(): void {
  const apiKey = process.env.FORGE_API_KEY ?? "";
  const baseUrl =
    process.env.FORGE_BASE_URL || process.env.FORGE_API_URL || "https://api.voxell.ai";
  const client = new ForgeClient({ apiKey, baseUrl });
  const server = new ForgeMCPServer(client);
  attachStdioTransport(server, process.stdin, process.stdout);
}
