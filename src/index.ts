import type { Readable, Writable } from "node:stream";
import {
  DEFAULT_KEYLESS_SPACE,
  FORGE_MODELS,
  FORGE_RERANK_TIERS,
  ForgeClient,
  PaymentRequiredError,
  buildPublicSpaces,
  resolveSpaceSlug,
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
export const SERVER_VERSION = "0.3.0";
export const PROVENANCE_FOOTER = "Verified via Voxell Forge (https://voxell.ai/retrieval/)";
export const SERVER_INSTRUCTIONS =
  "Voxell Forge MCP v0.3.0 works immediately with zero API key. Call resolve_library_id and query_verified_docs to resolve and query verified primary-source and compliance Spaces (SEC EDGAR filings, USPTO patents, NASA technical reports, arXiv technical papers, NIST AI RMF, HIPAA Security Rule, EU AI Act, SOC 2, OWASP LLM Top 10, Voxell Forge docs), search_verified_docs or ask_cited_answer for cited retrieval over public Spaces or private workspace corpora (with FORGE_API_KEY), and forge_xray_audit to audit local documents or public HTTPS URLs for cross-document contradictions.";

const EMBED_SERVER_INSTRUCTIONS =
  `${SERVER_INSTRUCTIONS} When vector tools are enabled, call list_models_and_spaces to inspect embedding tiers and embed to generate Turbo (1024d), Preon (384d), or Pro (2560d) vectors.`;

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

export interface PropertySchema {
  type?: "string" | "integer" | "array" | "object";
  description?: string;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  enum?: string[];
  items?: PropertySchema;
  properties?: Record<string, PropertySchema>;
  required?: string[];
  additionalProperties?: boolean;
  oneOf?: PropertySchema[];
}

export interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  annotations: ToolAnnotations;
  inputSchema: {
    type: "object";
    properties: Record<string, PropertySchema>;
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
    name: "resolve_library_id",
    title: "Resolve Primary-Source Corpus, Compliance Standard, or Space ID",
    description:
      "Zero-auth resolver. Matches primary-source, compliance, or documentation names (for example 'sec edgar', 'uspto patents', 'nasa', 'arxiv', 'nist ai rmf', 'hipaa', 'eu ai act', 'soc2', 'owasp', 'voxell') against indexed public Voxell Forge Spaces, returning Space slug (library_id), title, doc_count, active_conflicts, and /s/{slug}/mcp URL.",
    annotations: {
      title: "Resolve Primary-Source Corpus, Compliance Standard, or Space ID",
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
          minLength: 1,
          maxLength: 500,
          description:
            "Corpus, regulatory standard, or Space name to resolve (for example 'sec edgar', 'uspto patents', 'nasa', 'hipaa', 'eu ai act', 'soc2').",
        },
        libraryName: {
          type: "string",
          minLength: 1,
          maxLength: 500,
          description: "Optional alias for query (Context7 client compatibility).",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "query_verified_docs",
    title: "Query Verified Primary-Source or Compliance Space",
    description:
      "Zero-auth cited retrieval and grounded answer generation over any public Voxell Forge Space resolved by resolve_library_id (calibrated hybrid recall + in-house neural reranking + Coherence conflict check).",
    annotations: {
      title: "Query Verified Primary-Source or Compliance Space",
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
          minLength: 2,
          maxLength: 128,
          description:
            "Public Space slug returned by resolve_library_id (for example 'sec_edgar_filings', 'uspto_patents', 'nasa_technical_reports', 'hipaa-security-rule', or 'voxell_forge_docs').",
        },
        query: {
          type: "string",
          minLength: 1,
          maxLength: 2000,
          description:
            "Filing question, patent claim query, technical specification, or compliance control to verify.",
        },
        topic: {
          type: "string",
          minLength: 1,
          maxLength: 500,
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
  {
    name: "search_verified_docs",
    title: "Search Verified Documentation Passages",
    description:
      "Search verified passages with exact source citations. Queries your private workspace corpus when corpus and FORGE_API_KEY are set, or queries any public Space keylessly via https://api.voxell.ai/s/{space}/mcp (defaults to 'nasa_technical_reports' when keyless; supports 'sec_edgar_filings', 'uspto_patents', 'industry_technical_papers', and 'voxell_forge_docs').",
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
          minLength: 1,
          maxLength: 2000,
          description: "Search query, filing reference, patent claim term, or technical question to verify.",
        },
        corpus: {
          type: "string",
          minLength: 1,
          maxLength: 128,
          description: "Private Corpus ID in your Forge workspace (requires FORGE_API_KEY).",
        },
        space: {
          type: "string",
          minLength: 2,
          maxLength: 128,
          description:
            "Public or authorized Space slug (works keylessly; defaults to 'nasa_technical_reports' when corpus is omitted).",
        },
        top_k: {
          type: "integer",
          minimum: 1,
          maximum: 20,
          description: "Maximum number of verified passages to return (default 5, max 20).",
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
      "Synthesize a grounded answer strictly from verified source passages with numbered inline citations. Supports private workspace corpora (with FORGE_API_KEY) or keyless public Spaces (defaults to 'nasa_technical_reports' when corpus is omitted).",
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
          minLength: 1,
          maxLength: 2000,
          description: "Question to answer strictly from verified source passages.",
        },
        corpus: {
          type: "string",
          minLength: 1,
          maxLength: 128,
          description: "Private Corpus ID in your Forge workspace (requires FORGE_API_KEY).",
        },
        space: {
          type: "string",
          minLength: 2,
          maxLength: 128,
          description:
            "Public or authorized Space slug (works keylessly; defaults to 'nasa_technical_reports' when corpus is omitted).",
        },
        top_k: {
          type: "integer",
          minimum: 1,
          maximum: 20,
          description: "Maximum number of passages used to ground the answer (default 5, max 20).",
        },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "forge_xray_audit",
    title: "Audit Documents or URLs for Contradictions & RAG Readiness",
    description:
      "Keyless audit via POST https://api.voxell.ai/api/v1/agent/xray. Audits up to 10 documents or public HTTPS URLs for cross-document factual contradictions, RAG readiness score, and citation density. Returns scores, findings, and a 24h claim_url.",
    annotations: {
      title: "Audit Documents or URLs for Contradictions & RAG Readiness",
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
          minItems: 1,
          maxItems: 10,
          description:
            "1 to 10 documents ({name, text}, {title, content}, or public HTTPS {url}) to audit.",
          items: {
            type: "object",
            properties: {
              name: { type: "string", minLength: 1, maxLength: 256, description: "Document filename or identifier." },
              title: { type: "string", minLength: 1, maxLength: 256, description: "Optional alias for document name." },
              text: { type: "string", minLength: 1, maxLength: 200000, description: "Inline document text." },
              content: { type: "string", minLength: 1, maxLength: 200000, description: "Optional alias for inline document text." },
              url: { type: "string", minLength: 8, maxLength: 2048, description: "Public HTTPS URL to fetch and audit." },
            },
            additionalProperties: false,
          },
        },
        corpus_name: {
          type: "string",
          minLength: 1,
          maxLength: 128,
          description: "Optional slug for the generated /llms.txt preview.",
        },
      },
      required: ["documents"],
      additionalProperties: false,
    },
  },
];

// Opt-in vector SDK tools (enabled via FORGE_MCP_ENABLE_EMBED=1 or { includeEmbedTools: true }).
export const EMBED_TOOLS: ToolDefinition[] = [
  {
    name: "embed",
    title: "Generate Turbo, Preon, or Pro Embeddings",
    description:
      "Generate L2-normalized vector embeddings with Voxell Forge (requires FORGE_API_KEY; get a free key at https://dash.voxell.ai/keys). Models: 'turbo' (1024d, $0 sandbox, default), 'preon' (384d, $0.04/1M tokens), and 'pro' (2560d, $0.12/1M tokens, Matryoshka truncation 256..2560).",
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
          oneOf: [
            { type: "string", minLength: 1, maxLength: 100000 },
            { type: "array", minItems: 1, maxItems: 128, items: { type: "string", minLength: 1, maxLength: 100000 } },
          ],
          description: "A non-empty string or array of strings to embed.",
        },
        model: {
          type: "string",
          enum: ["turbo", "preon", "pro"],
          description: "Embedding tier: 'turbo' (1024d), 'preon' (384d), or 'pro' (2560d).",
        },
        dim: {
          type: "integer",
          minimum: 1,
          maximum: 4096,
          description: "Optional Matryoshka output dimension (for example 256, 512, 1024, or 2560).",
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
      "List active Voxell Forge embedding tiers, calibrated reranking, and keyless public Spaces. Works with zero API key.",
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
];

function validatePropertyValue(propName: string, value: unknown, schema: PropertySchema): void {
  if (value === null) {
    throw new Error(`Invalid argument '${propName}': null is not allowed`);
  }

  if (schema.oneOf && schema.oneOf.length > 0) {
    let lastErr: Error | undefined;
    for (const branch of schema.oneOf) {
      try {
        validatePropertyValue(propName, value, branch);
        return;
      } catch (e) {
        lastErr = e instanceof Error ? e : new Error(String(e));
      }
    }
    throw lastErr ?? new Error(`Invalid argument '${propName}': did not match allowed schema`);
  }

  switch (schema.type) {
    case "string": {
      if (typeof value !== "string") {
        throw new Error(`Invalid argument '${propName}': expected a string, got ${typeof value}`);
      }
      if (value.includes("\0")) {
        throw new Error(`Invalid argument '${propName}': NUL byte is not allowed`);
      }
      const trimmed = value.trim();
      if ((schema.minLength ?? 1) > 0 && trimmed.length < (schema.minLength ?? 1)) {
        throw new Error(`Invalid argument '${propName}': must be a non-empty string of at least ${schema.minLength ?? 1} character(s)`);
      }
      if (schema.maxLength !== undefined && value.length > schema.maxLength) {
        throw new Error(`Invalid argument '${propName}': exceeds maximum length of ${schema.maxLength} characters`);
      }
      if (schema.enum && !schema.enum.includes(value)) {
        throw new Error(`Invalid argument '${propName}': must be one of ${schema.enum.join(", ")}`);
      }
      return;
    }
    case "integer": {
      if (typeof value !== "number" || !Number.isFinite(value) || !Number.isInteger(value)) {
        throw new Error(`Invalid argument '${propName}': expected an integer`);
      }
      if (schema.minimum !== undefined && value < schema.minimum) {
        throw new Error(`Invalid argument '${propName}': must be >= ${schema.minimum}`);
      }
      if (schema.maximum !== undefined && value > schema.maximum) {
        throw new Error(`Invalid argument '${propName}': must be <= ${schema.maximum}`);
      }
      return;
    }
    case "array": {
      if (!Array.isArray(value)) {
        throw new Error(`Invalid argument '${propName}': expected an array`);
      }
      if (schema.minItems !== undefined && value.length < schema.minItems) {
        throw new Error(`Invalid argument '${propName}': requires at least ${schema.minItems} item(s)`);
      }
      if (schema.maxItems !== undefined && value.length > schema.maxItems) {
        throw new Error(`Invalid argument '${propName}': accepts at most ${schema.maxItems} item(s)`);
      }
      if (schema.items) {
        for (let i = 0; i < value.length; i++) {
          validatePropertyValue(`${propName}[${i}]`, value[i], schema.items);
        }
      }
      return;
    }
    case "object": {
      if (typeof value !== "object" || Array.isArray(value)) {
        throw new Error(`Invalid argument '${propName}': expected a JSON object`);
      }
      const obj = value as Record<string, unknown>;
      const props = schema.properties ?? {};
      if (schema.additionalProperties === false) {
        for (const k of Object.keys(obj)) {
          if (!Object.prototype.hasOwnProperty.call(props, k)) {
            throw new Error(`Invalid argument '${propName}.${k}': unknown property`);
          }
        }
      }
      if (schema.required) {
        for (const reqKey of schema.required) {
          if (!Object.prototype.hasOwnProperty.call(obj, reqKey) || obj[reqKey] === undefined || obj[reqKey] === null) {
            throw new Error(`Missing required argument '${propName}.${reqKey}'`);
          }
        }
      }
      for (const [k, v] of Object.entries(obj)) {
        if (v !== undefined && Object.prototype.hasOwnProperty.call(props, k)) {
          validatePropertyValue(`${propName}.${k}`, v, props[k]);
        }
      }
      return;
    }
    default:
      return;
  }
}

export function validateToolArguments(tool: ToolDefinition, rawArgs: unknown): Record<string, unknown> {
  if (rawArgs === undefined) {
    rawArgs = {};
  }
  if (rawArgs === null || typeof rawArgs !== "object" || Array.isArray(rawArgs)) {
    throw new Error(`Invalid arguments for '${tool.name}': expected a JSON object`);
  }
  const args = rawArgs as Record<string, unknown>;
  const schema = tool.inputSchema;

  if (schema.additionalProperties === false) {
    for (const key of Object.keys(args)) {
      if (!Object.prototype.hasOwnProperty.call(schema.properties, key)) {
        const allowed = Object.keys(schema.properties);
        throw new Error(
          `Invalid argument '${key}' for '${tool.name}': unknown parameter (allowed: ${allowed.length > 0 ? allowed.join(", ") : "none"})`,
        );
      }
    }
  }

  if (schema.required) {
    for (const reqKey of schema.required) {
      if (!Object.prototype.hasOwnProperty.call(args, reqKey) || args[reqKey] === undefined || args[reqKey] === null) {
        throw new Error(`Missing required argument '${reqKey}' for '${tool.name}'`);
      }
    }
  }

  for (const [key, val] of Object.entries(args)) {
    if (val === undefined) continue;
    const propSchema = schema.properties[key];
    if (propSchema) {
      validatePropertyValue(key, val, propSchema);
    }
  }

  if (tool.name === "forge_xray_audit") {
    const docs = args.documents as Array<Record<string, unknown>>;
    docs.forEach((d, idx) => {
      if (typeof d.url === "string") {
        let parsedUrl: URL;
        try {
          parsedUrl = new URL(d.url.trim());
        } catch {
          throw new Error(`Invalid argument 'documents[${idx}].url': must be a valid HTTPS URL`);
        }
        if (parsedUrl.protocol !== "https:") {
          throw new Error(`Invalid argument 'documents[${idx}].url': only https:// URLs are allowed`);
        }
      }
      if (!d.text && !d.content && !d.url) {
        throw new Error(`Invalid argument 'documents[${idx}]': provide 'text', 'content', or 'url'`);
      }
    });
  }

  return args;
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
    `- **GEO Citation Score:** ${geoScore}/100`,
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

export interface ForgeMCPServerOptions {
  includeEmbedTools?: boolean;
}

export class ForgeMCPServer {
  private readonly client: ForgeClient;
  private readonly activeTools: ToolDefinition[];
  private readonly instructions: string;

  constructor(client: ForgeClient, opts: ForgeMCPServerOptions = {}) {
    this.client = client;
    if (opts.includeEmbedTools) {
      this.activeTools = [...TOOLS, ...EMBED_TOOLS];
      this.instructions = EMBED_SERVER_INSTRUCTIONS;
    } else {
      this.activeTools = TOOLS;
      this.instructions = SERVER_INSTRUCTIONS;
    }
  }

  async handleMessage(msg: JsonRpcRequest): Promise<JsonRpcResponse | null> {
    if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
      return {
        jsonrpc: "2.0",
        id: msg && typeof msg === "object" && !Array.isArray(msg) ? (msg.id ?? null) : null,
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
              instructions: this.instructions,
            },
          };
        }
        case "ping":
          return { jsonrpc: "2.0", id: msg.id, result: {} };
        case "tools/list":
          return { jsonrpc: "2.0", id: msg.id, result: { tools: this.activeTools } };
        case "tools/call": {
          if (msg.params !== undefined && (msg.params === null || typeof msg.params !== "object" || Array.isArray(msg.params))) {
            return {
              jsonrpc: "2.0",
              id: msg.id,
              error: { code: -32602, message: "Invalid params: expected a JSON object" },
            };
          }
          return await this.handleToolCall(msg.id, msg.params || {});
        }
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
    const toolDef = this.activeTools.find((t) => t.name === name);
    if (!toolDef) {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: `Unknown tool: ${name}` },
      };
    }

    try {
      const validatedArgs = validateToolArguments(toolDef, params.arguments);
      const result = await this.dispatchTool(name, validatedArgs);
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
      case "search_verified_docs":
      case "ask_cited_answer": {
        const query = (args.query as string).trim();
        const topK = args.top_k as number | undefined;
        const corpusRaw = typeof args.corpus === "string" ? args.corpus.trim() : "";
        const spaceRaw = typeof args.space === "string" ? args.space.trim() : "";

        if (corpusRaw.length > 0 && spaceRaw.length > 0) {
          throw new Error("Invalid arguments: provide either 'corpus' (private workspace) or 'space' (public/shared Space), not both");
        }

        if (corpusRaw.length > 0) {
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
          input: args.input as string | string[],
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
        const remoteUrl = `${this.client.baseUrl}/mcp`;
        const lines: string[] = [
          "### Voxell Forge Models, Calibrated Reranking & Primary-Source Spaces",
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
              `- **${t.id}**: ${t.description} (${t.ndcg_at_10} nDCG@10, ${t.strict_at_1_pct}% Answer@1, ${t.conflicts_endpoint})`,
          ),
          "",
          "#### Keyless Primary-Source Spaces (`search_verified_docs` & `ask_cited_answer`)",
          ...spaces.map(
            (s) =>
              `- **${s.id}** (${s.label}): \`${s.mcp_url}\`${s.default ? " [default keyless Space]" : ""}`,
          ),
          "",
          `#### Remote Streamable HTTP MCP`,
          `- Unified Endpoint: \`${remoteUrl}\``,
        ];
        return {
          content: [{ type: "text", text: lines.join("\n") }],
          structuredContent: {
            models: FORGE_MODELS,
            rerank_tiers: FORGE_RERANK_TIERS,
            public_spaces: spaces,
            remote_mcp: {
              url: remoteUrl,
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
        const libraryId = resolveSpaceSlug(args.library_id as string);
        const query =
          (typeof args.query === "string" && args.query.trim()) ||
          (typeof args.topic === "string" && args.topic.trim()) ||
          "";
        const topK = args.top_k as number | undefined;
        const res = await this.client.callTryMCPTool("query_verified_docs", {
          library_id: libraryId,
          query,
          ...(topK !== undefined ? { top_k: topK } : {}),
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

export function buildServer(client: ForgeClient, opts: ForgeMCPServerOptions = {}): ForgeMCPServer {
  return new ForgeMCPServer(client, opts);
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
  const includeEmbedTools = process.env.FORGE_MCP_ENABLE_EMBED === "1";
  const client = new ForgeClient({ apiKey, baseUrl });
  const server = new ForgeMCPServer(client, { includeEmbedTools });
  attachStdioTransport(server, process.stdin, process.stdout);
}
