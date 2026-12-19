// Voxell Forge API client for @voxell/forge-mcp v0.3.1.
// Primary-Source Authority & Workspace MCP client supporting keyless Public Spaces
// (/s/{space}/mcp), universal Atlas Space resolution (/mcp/try), keyless Contradiction
// X-Ray audits (/api/v1/agent/xray), and authenticated workspace corpora (/v1/answers/{corpus}/query).

export interface ForgeModel {
  id: string;
  dim: number;
  mrl_range: string;
  pricing: string;
  default: boolean;
}

export interface ForgeRerankTier {
  id: string;
  description: string;
  ndcg_at_10: number;
  strict_at_1_pct: number;
  conflicts_endpoint: string;
}

export interface PublicSpaceInfo {
  id: string;
  slug: string;
  label: string;
  keyless: boolean;
  default: boolean;
  mcp_url: string;
}

// Advertised GA embedding models (opt-in via FORGE_MCP_ENABLE_EMBED=1 or SDK client).
export const FORGE_MODELS: ForgeModel[] = [
  {
    id: "turbo",
    dim: 1024,
    mrl_range: "256..1024",
    pricing: "$0 sandbox (20 RPM / 5M tokens/mo on Free, 60 RPM on paid plans)",
    default: true,
  },
  {
    id: "preon",
    dim: 384,
    mrl_range: "128..384",
    pricing: "$0.04 per 1M tokens (paid default with Smart Dictionary)",
    default: false,
  },
  {
    id: "pro",
    dim: 2560,
    mrl_range: "256..2560",
    pricing: "$0.12 per 1M tokens",
    default: false,
  },
];

export const FORGE_RERANK_TIERS: ForgeRerankTier[] = [
  {
    id: "max",
    description:
      "Calibrated hybrid retrieval (IDF lexical recall + dense HNSW) with in-house neural reranking and Coherence contradiction holds (87% answer@1, 95% answer@3 across 800 certified questions)",
    ndcg_at_10: 0.847,
    strict_at_1_pct: 86.7,
    conflicts_endpoint: "GET /v1/answers/{corpus}/conflicts",
  },
];

export const DEFAULT_KEYLESS_SPACE = "nasa_technical_reports";

export function buildPublicSpaces(baseUrl = "https://api.voxell.ai"): PublicSpaceInfo[] {
  const clean = baseUrl.replace(/\/+$/, "");
  return [
    {
      id: "sec_edgar_filings",
      slug: "sec_edgar_filings",
      label: "SEC EDGAR Filings (2,010 filings, 183,955 passages, 93.5% answer@1)",
      keyless: true,
      default: false,
      mcp_url: `${clean}/s/sec_edgar_filings/mcp`,
    },
    {
      id: "uspto_patents",
      slug: "uspto_patents",
      label: "USPTO Granted Patents (4,008 patents, 378,252 passages, 90.0% answer@1)",
      keyless: true,
      default: false,
      mcp_url: `${clean}/s/uspto_patents/mcp`,
    },
    {
      id: "nasa_technical_reports",
      slug: "nasa_technical_reports",
      label: "NASA Technical Reports (1,210 reports, 378,725 passages, 78.4% answer@1)",
      keyless: true,
      default: true,
      mcp_url: `${clean}/s/nasa_technical_reports/mcp`,
    },
    {
      id: "industry_technical_papers",
      slug: "industry_technical_papers",
      label: "arXiv Technical Papers (589 papers, 39,953 passages, 85.0% answer@1)",
      keyless: true,
      default: false,
      mcp_url: `${clean}/s/industry_technical_papers/mcp`,
    },
    {
      id: "voxell_forge_docs",
      slug: "product_faq",
      label: "Voxell Forge Product & Architecture Documentation",
      keyless: true,
      default: false,
      mcp_url: `${clean}/s/product_faq/mcp`,
    },
  ];
}

const SPACE_ALIASES: Record<string, string> = {
  voxell_forge_docs: "product_faq",
  forge_docs: "product_faq",
  sec: "sec_edgar_filings",
  sec_edgar: "sec_edgar_filings",
  "sec-edgar": "sec_edgar_filings",
  sec_filings: "sec_edgar_filings",
  "sec-filings": "sec_edgar_filings",
  uspto: "uspto_patents",
  "uspto-patents": "uspto_patents",
  patents: "uspto_patents",
  nasa: "nasa_technical_reports",
  "nasa-reports": "nasa_technical_reports",
  nasa_reports: "nasa_technical_reports",
  arxiv: "industry_technical_papers",
  arxiv_papers: "industry_technical_papers",
  "arxiv-papers": "industry_technical_papers",
  arxiv_technical_papers: "industry_technical_papers",
  nist: "nist-ai-rmf",
  hipaa: "hipaa-security-rule",
  soc2: "soc2-trust-criteria",
  owasp: "owasp-llm-top-10",
};

const SPACE_RE = /^[a-z0-9][a-z0-9_-]{1,126}[a-z0-9]$/;
const CORPUS_RE = /^[a-z0-9_-]{1,27}$/;

export function resolveSpaceSlug(value: string): string {
  const trimmed = value.trim().toLowerCase();
  const mapped = SPACE_ALIASES[trimmed] ?? trimmed;
  if (!SPACE_RE.test(mapped)) {
    throw new Error("Invalid argument 'space': must be a valid Space slug (lowercase letters, digits, '-' or '_')");
  }
  return mapped;
}

export function validateCorpusId(value: unknown): string {
  if (typeof value !== "string" || !CORPUS_RE.test(value.trim())) {
    throw new Error("Invalid argument 'corpus': must match /^[a-z0-9_-]{1,27}$/");
  }
  return value.trim();
}

export interface AgentDocumentInput {
  title?: string;
  name?: string;
  content?: string;
  text?: string;
  url?: string;
}

export interface XRayAuditArgs {
  documents: AgentDocumentInput[];
  corpus_name?: string;
}

export interface BakeOffCompareArgs {
  query?: string;
  queries?: string[];
  documents?: AgentDocumentInput[];
  sample_corpus?: AgentDocumentInput[];
  claim_id?: string;
}

export interface EmbedArgs {
  input?: string | string[];
  texts?: string | string[];
  model?: string;
  dim?: number;
  input_type?: "query" | "document";
}

export interface EmbedBody {
  texts: string[];
  model: string;
  input_type: string;
  dim?: number;
}

export interface EmbedResponse {
  embeddings: number[][];
  tokens: number;
  model: string;
  dim: number;
  latency_ms: number;
}

export class ForgeError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ForgeError";
    this.status = status;
  }
}

export class PaymentRequiredError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly claimUrl?: string;
  readonly checkoutUrl?: string;

  constructor(opts: { status?: number; detail: string; claimUrl?: string; checkoutUrl?: string }) {
    const code = opts.status ?? 402;
    const links: string[] = [];
    if (opts.claimUrl) {
      links.push(`Claim URL: ${opts.claimUrl}`);
    }
    if (opts.checkoutUrl && opts.checkoutUrl !== opts.claimUrl) {
      links.push(`Checkout URL: ${opts.checkoutUrl}`);
    }
    const suffix = links.length > 0 ? `\nUnlock in 1 click:\n${links.join("\n")}` : "";
    super(`Voxell Forge HTTP ${code}: ${opts.detail}${suffix}`);
    this.name = "PaymentRequiredError";
    this.status = code;
    this.detail = opts.detail;
    this.claimUrl = opts.claimUrl;
    this.checkoutUrl = opts.checkoutUrl;
  }
}

export function parsePaymentRequired(
  status: number,
  parsed: unknown,
  rawText: string,
  statusText: string,
): PaymentRequiredError {
  let detail = rawText || statusText || "plan allowance reached or activation required";
  let claimUrl: string | undefined;
  let checkoutUrl: string | undefined;

  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.message === "string" && obj.message.trim().length > 0) {
      detail = obj.message.trim();
    } else if (typeof obj.error === "string" && obj.error.trim().length > 0) {
      detail = obj.error.trim();
    } else if (obj.error && typeof obj.error === "object") {
      const nested = obj.error as Record<string, unknown>;
      if (typeof nested.message === "string" && nested.message.trim().length > 0) {
        detail = nested.message.trim();
      } else {
        detail = JSON.stringify(obj.error);
      }
      if (typeof nested.claim_url === "string" && nested.claim_url.trim().length > 0) {
        claimUrl = nested.claim_url.trim();
      }
      if (typeof nested.checkout_url === "string" && nested.checkout_url.trim().length > 0) {
        checkoutUrl = nested.checkout_url.trim();
      }
    }
    if (typeof obj.claim_url === "string" && obj.claim_url.trim().length > 0) {
      claimUrl = obj.claim_url.trim();
    }
    if (typeof obj.checkout_url === "string" && obj.checkout_url.trim().length > 0) {
      checkoutUrl = obj.checkout_url.trim();
    } else if (!claimUrl && typeof obj.upgrade_url === "string" && obj.upgrade_url.trim().length > 0) {
      checkoutUrl = obj.upgrade_url.trim();
    }
  }

  return new PaymentRequiredError({ status, detail, claimUrl, checkoutUrl });
}

/** Accept a string or string[] (from `input` or `texts`); reject empties or non-strings. */
export function normalizeTexts(input: unknown): string[] {
  if (typeof input === "string") {
    if (input.trim().length === 0) throw new Error("Invalid argument 'input': text must not be empty");
    return [input];
  }
  if (Array.isArray(input)) {
    if (input.length === 0) throw new Error("Invalid argument 'input': array must not be empty");
    for (const t of input) {
      if (typeof t !== "string" || t.trim().length === 0) {
        throw new Error("Invalid argument 'input': every item must be a non-empty string");
      }
    }
    return input as string[];
  }
  throw new Error("Invalid argument 'input': must be a string or array of strings");
}

/** Build the /v1/embed request body. Defaults: model=turbo, input_type=document. */
export function buildEmbedBody(args: EmbedArgs): EmbedBody {
  const texts = normalizeTexts(args.input ?? args.texts);
  const rawModel = typeof args.model === "string" ? args.model.trim().toLowerCase() : "";
  const model = rawModel.length > 0 ? rawModel : "turbo";
  const body: EmbedBody = {
    texts,
    model,
    input_type: args.input_type ?? "document",
  };
  if (typeof args.dim === "number" && Number.isInteger(args.dim) && args.dim > 0) {
    body.dim = args.dim;
  }
  return body;
}

/** Validate and normalize the /v1/embed API response. */
export function parseEmbedResponse(raw: unknown, requestedModel: string): EmbedResponse {
  if (!raw || typeof raw !== "object") {
    throw new Error("invalid Forge response: not an object");
  }
  const r = raw as Record<string, unknown>;
  const e = r.embeddings;
  if (!Array.isArray(e) || e.length === 0 || !Array.isArray(e[0])) {
    throw new Error("invalid Forge response: missing embeddings");
  }
  const embeddings = e as number[][];
  return {
    embeddings,
    tokens: typeof r.tokens === "number" ? r.tokens : 0,
    model: requestedModel,
    dim: typeof r.dim === "number" ? r.dim : embeddings[0].length,
    latency_ms: typeof r.latency_ms === "number" ? r.latency_ms : 0,
  };
}

export function normalizeAgentDocuments(docs: unknown): AgentDocumentInput[] {
  if (!Array.isArray(docs) || docs.length === 0) {
    throw new Error("Invalid argument 'documents': must be a non-empty array of up to 10 documents");
  }
  if (docs.length > 10) {
    throw new Error("Invalid argument 'documents': accepts at most 10 items per audit");
  }
  return docs.map((item, idx) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(
        `Invalid argument 'documents[${idx}]': must be an object with {name, text}, {title, content}, or {url}`,
      );
    }
    const d = item as Record<string, unknown>;
    const out: AgentDocumentInput = {};
    if (typeof d.title === "string" && d.title.trim()) out.title = d.title.trim();
    if (typeof d.name === "string" && d.name.trim()) out.name = d.name.trim();
    if (typeof d.content === "string" && d.content.trim()) out.content = d.content.trim();
    if (typeof d.text === "string" && d.text.trim()) out.text = d.text.trim();
    if (typeof d.url === "string" && d.url.trim()) out.url = d.url.trim();
    if (!out.content && !out.text && !out.url) {
      throw new Error(
        `Invalid argument 'documents[${idx}]': must provide text, content, or a public HTTPS url`,
      );
    }
    return out;
  });
}

export interface ForgeClientOptions {
  apiKey?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  userAgent?: string;
}

export class ForgeClient {
  readonly apiKey: string;
  readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly userAgent: string;

  constructor(opts: ForgeClientOptions = {}) {
    this.apiKey = (opts.apiKey ?? "").trim();
    this.baseUrl = (opts.baseUrl || "https://api.voxell.ai").replace(/\/+$/, "");
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.userAgent = opts.userAgent ?? "@voxell/forge-mcp/0.3.1";
  }

  private buildHeaders(includeAuth: boolean): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": this.userAgent,
    };
    if (includeAuth && this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }
    return headers;
  }

  private async postJson(path: string, body: unknown, requireKey: boolean): Promise<unknown> {
    if (requireKey && !this.apiKey) {
      throw new ForgeError(
        "FORGE_API_KEY is not set. Create a free workspace key at https://dash.voxell.ai/keys or omit 'corpus' to query public Spaces (sec_edgar_filings, uspto_patents, nasa_technical_reports, industry_technical_papers).",
        401,
      );
    }

    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: this.buildHeaders(Boolean(this.apiKey)),
      body: JSON.stringify(body),
    });

    const rawText = await res.text();
    let parsed: unknown = rawText;
    if (rawText.length > 0) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = rawText;
      }
    }

    if (res.status === 402) {
      throw parsePaymentRequired(402, parsed, rawText, res.statusText);
    }
    if (
      res.status === 429 &&
      parsed &&
      typeof parsed === "object" &&
      ("checkout_url" in parsed || "claim_url" in parsed)
    ) {
      throw parsePaymentRequired(429, parsed, rawText, res.statusText);
    }

    if (!res.ok) {
      let msg = res.statusText || `HTTP ${res.status}`;
      if (parsed && typeof parsed === "object") {
        const obj = parsed as Record<string, unknown>;
        if (typeof obj.error === "string" && obj.error.trim()) {
          msg = obj.error.trim();
        } else if (typeof obj.message === "string" && obj.message.trim()) {
          msg = obj.message.trim();
        }
      } else if (typeof parsed === "string" && parsed.trim()) {
        msg = parsed.trim();
      }
      throw new ForgeError(`Forge API error ${res.status}: ${msg}`, res.status);
    }

    return parsed;
  }

  async embed(args: EmbedArgs): Promise<EmbedResponse> {
    const body = buildEmbedBody(args);
    const raw = await this.postJson("/v1/embed", body, true);
    return parseEmbedResponse(raw, body.model);
  }

  async xrayAudit(args: XRayAuditArgs): Promise<Record<string, unknown>> {
    const documents = normalizeAgentDocuments(args.documents);
    const payload: Record<string, unknown> = { documents };
    if (typeof args.corpus_name === "string" && args.corpus_name.trim()) {
      payload.corpus_name = args.corpus_name.trim();
    }
    const raw = await this.postJson("/api/v1/agent/xray", payload, false);
    if (!raw || typeof raw !== "object") {
      throw new Error("Unexpected response from /api/v1/agent/xray");
    }
    return raw as Record<string, unknown>;
  }

  async bakeoffCompare(args: BakeOffCompareArgs): Promise<Record<string, unknown>> {
    const query = typeof args.query === "string" ? args.query.trim() : "";
    const queries = Array.isArray(args.queries)
      ? args.queries.filter((q): q is string => typeof q === "string" && q.trim().length > 0).map((q) => q.trim())
      : [];
    if (!query && queries.length === 0) {
      throw new Error("Invalid argument 'query': provide query (string) or queries (non-empty string array)");
    }
    const payload: Record<string, unknown> = {};
    if (query) payload.query = query;
    if (queries.length > 0) payload.queries = queries.slice(0, 5);
    if (typeof args.claim_id === "string" && args.claim_id.trim()) {
      payload.claim_id = args.claim_id.trim();
    }
    const docsInput = args.documents ?? args.sample_corpus;
    if (docsInput !== undefined) {
      payload.documents = normalizeAgentDocuments(docsInput);
    }
    const raw = await this.postJson("/api/v1/agent/bakeoff", payload, false);
    if (!raw || typeof raw !== "object") {
      throw new Error("Unexpected response from /api/v1/agent/bakeoff");
    }
    return raw as Record<string, unknown>;
  }

  async queryPrivateCorpus(
    corpus: string,
    query: string,
    mode: "vectors" | "answer",
    topK?: number,
  ): Promise<unknown> {
    const validCorpus = validateCorpusId(corpus);
    const body: Record<string, unknown> = { query, mode };
    if (topK !== undefined) {
      body.top_k = topK;
    }
    return this.postJson(`/v1/answers/${encodeURIComponent(validCorpus)}/query`, body, true);
  }

  async callPublicSpaceTool(
    spaceInput: string,
    toolName: "search_verified_docs" | "ask_cited_answer",
    toolArgs: { query: string; top_k?: number },
  ): Promise<Record<string, unknown>> {
    const resolvedSlug = resolveSpaceSlug(spaceInput);
    const raw = await this.postJson(
      `/s/${encodeURIComponent(resolvedSlug)}/mcp`,
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: toolName,
          arguments: toolArgs,
        },
      },
      false,
    );
    if (raw && typeof raw === "object") {
      const rpc = raw as {
        result?: Record<string, unknown>;
        error?: { code?: number; message?: string };
      };
      if (rpc.error) {
        throw new ForgeError(
          `Forge Space MCP RPC ${rpc.error.code ?? -32000}: ${rpc.error.message ?? "RPC error"}`,
          400,
        );
      }
      if (rpc.result && typeof rpc.result === "object") {
        return rpc.result;
      }
    }
    throw new Error("Unexpected response from Forge Space MCP endpoint");
  }

  async callTryMCPTool(
    toolName: "resolve_library_id" | "query_verified_docs",
    toolArgs: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const raw = await this.postJson(
      "/mcp/try",
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: toolName,
          arguments: toolArgs,
        },
      },
      false,
    );
    if (raw && typeof raw === "object") {
      const rpc = raw as {
        result?: Record<string, unknown>;
        error?: { code?: number; message?: string };
      };
      if (rpc.error) {
        throw new ForgeError(
          `Forge Try MCP RPC ${rpc.error.code ?? -32000}: ${rpc.error.message ?? "RPC error"}`,
          400,
        );
      }
      if (rpc.result && typeof rpc.result === "object") {
        return rpc.result;
      }
    }
    throw new Error("Unexpected response from Forge /mcp/try endpoint");
  }
}
