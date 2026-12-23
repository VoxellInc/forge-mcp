// Voxell Forge API client for @voxell/forge-mcp v0.4.0.
// Primary-Source Authority & Workspace MCP client supporting keyless Public Spaces
// (/s/{space}/mcp), universal Atlas Space resolution (/mcp/try), keyless Contradiction
// X-Ray audits (/api/v1/agent/xray), 1-click browser OAuth dashboard unlock
// (/api/v1/mcp/approve/*), authenticated remote /mcp tool proxying, and private
// workspace corpora (/v1/answers/{corpus}/query).

import {
  loadGrant,
  removeGrant,
  saveGrant,
  type AgentGrant,
  type SaveGrantInput,
} from "./grants.js";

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

export const DEFAULT_APPROVAL_GROUPS = [
  "build",
  "measure",
  "publish",
  "integrate",
  "settings",
] as const;

export type ForgeAuthSource = "explicit" | "grant" | "none";

export interface ApprovalStartResponse {
  user_code: string;
  approval_url: string;
  poll_token: string;
  expires_in: number;
  interval_ms: number;
}

export interface ApprovalPollResult {
  status: "pending" | "approved" | "expired" | "denied";
  access_token?: string;
  key_prefix?: string;
  account?: string;
  issued_at?: string;
  expires_at?: string;
  interval_ms?: number;
}

export interface RemoteMcpTool {
  name: string;
  title?: string;
  description?: string;
  annotations?: Record<string, unknown>;
  inputSchema?: {
    type: "object";
    properties?: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
}

export interface RemoteMcpCallResult {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  _meta?: Record<string, unknown>;
  isError?: boolean;
}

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

function parseApprovalPayload(raw: unknown, eventName?: string): ApprovalPollResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    if (eventName === "expired") return { status: "expired" };
    if (eventName === "denied" || eventName === "rejected") return { status: "denied" };
    return { status: "pending" };
  }
  const obj = raw as Record<string, unknown>;
  const statusStr =
    typeof obj.status === "string"
      ? obj.status.trim().toLowerCase()
      : eventName
        ? eventName.trim().toLowerCase()
        : "pending";
  const tokenCandidate =
    typeof obj.access_token === "string" && obj.access_token.trim()
      ? obj.access_token.trim()
      : typeof obj.token === "string" && obj.token.trim()
        ? obj.token.trim()
        : undefined;

  if (statusStr === "approved" && tokenCandidate) {
    return {
      status: "approved",
      access_token: tokenCandidate,
      ...(typeof obj.key_prefix === "string" && obj.key_prefix.trim()
        ? { key_prefix: obj.key_prefix.trim() }
        : {}),
      ...(typeof obj.account === "string" && obj.account.trim()
        ? { account: obj.account.trim() }
        : typeof obj.email === "string" && obj.email.trim()
          ? { account: obj.email.trim() }
          : {}),
      ...(typeof obj.issued_at === "string" && obj.issued_at.trim()
        ? { issued_at: obj.issued_at.trim() }
        : {}),
      ...(typeof obj.expires_at === "string" && obj.expires_at.trim()
        ? { expires_at: obj.expires_at.trim() }
        : {}),
    };
  }

  if (statusStr === "expired") {
    return { status: "expired" };
  }
  if (statusStr === "denied" || statusStr === "rejected") {
    return { status: "denied" };
  }
  return {
    status: "pending",
    ...(typeof obj.interval_ms === "number" && Number.isFinite(obj.interval_ms)
      ? { interval_ms: obj.interval_ms }
      : {}),
  };
}

function parseRpcPayloadFromBody(rawText: string, contentType: string | null): unknown {
  if (!rawText.trim()) {
    return {};
  }
  if (contentType && contentType.toLowerCase().includes("text/event-stream")) {
    const normalized = rawText.replace(/\r\n/g, "\n");
    const blocks = normalized.split("\n\n");
    let lastJson: unknown = undefined;
    for (const block of blocks) {
      const dataLines: string[] = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
      if (dataLines.length > 0) {
        const joined = dataLines.join("\n").trim();
        if (joined) {
          try {
            lastJson = JSON.parse(joined);
          } catch {
            // Ignore non-JSON SSE frames.
          }
        }
      }
    }
    if (lastJson !== undefined) {
      return lastJson;
    }
  }
  try {
    return JSON.parse(rawText);
  } catch {
    return rawText;
  }
}

function buildStepUpResult(payload: Record<string, unknown>): RemoteMcpCallResult {
  const approvalUrl =
    typeof payload.approval_url === "string" ? payload.approval_url.trim() : "";
  const message =
    typeof payload.message === "string" && payload.message.trim()
      ? payload.message.trim()
      : approvalUrl
        ? `Step-up human approval required for this action. Approve in browser: ${approvalUrl}`
        : "Step-up human approval required for this action.";
  return {
    content: [{ type: "text", text: message }],
    structuredContent: {
      ...payload,
      requires_step_up: true,
      ...(approvalUrl ? { approval_url: approvalUrl } : {}),
    },
    ...(approvalUrl
      ? {
          _meta: {
            elicitation: {
              mode: "url",
              url: approvalUrl,
            },
          },
        }
      : {}),
    ...(typeof payload.isError === "boolean" ? { isError: payload.isError } : {}),
  };
}

export interface ForgeClientOptions {
  apiKey?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  userAgent?: string;
  grantsPath?: string;
  disableGrantStore?: boolean;
}

export class ForgeClient {
  private readonly explicitApiKey: string;
  private activeGrant: AgentGrant | null = null;
  readonly baseUrl: string;
  readonly grantsPath?: string;
  private readonly fetchImpl: typeof fetch;
  private readonly userAgent: string;

  constructor(opts: ForgeClientOptions = {}) {
    this.explicitApiKey = (opts.apiKey ?? "").trim();
    this.baseUrl = (opts.baseUrl || "https://api.voxell.ai").replace(/\/+$/, "");
    this.grantsPath = opts.grantsPath;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.userAgent = opts.userAgent ?? "@voxell/forge-mcp/0.4.0";

    if (!this.explicitApiKey && !opts.disableGrantStore) {
      this.activeGrant = loadGrant(this.baseUrl, { grantsPath: this.grantsPath });
    }
  }

  get apiKey(): string {
    return this.explicitApiKey || this.activeGrant?.token || "";
  }

  get authSource(): ForgeAuthSource {
    if (this.explicitApiKey) return "explicit";
    if (this.activeGrant?.token) return "grant";
    return "none";
  }

  get grant(): AgentGrant | null {
    return this.activeGrant;
  }

  applyApprovedGrant(input: SaveGrantInput): AgentGrant {
    const saved = saveGrant(this.baseUrl, input, { grantsPath: this.grantsPath });
    this.activeGrant = saved;
    return saved;
  }

  revokeStoredGrant(): boolean {
    if (this.explicitApiKey) {
      return false;
    }
    this.activeGrant = null;
    return removeGrant(this.baseUrl, { grantsPath: this.grantsPath });
  }

  private buildHeaders(includeAuth: boolean, accept = "application/json"): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: accept,
      "Content-Type": "application/json",
      "User-Agent": this.userAgent,
    };
    const key = this.apiKey;
    if (includeAuth && key) {
      headers.Authorization = `Bearer ${key}`;
    }
    return headers;
  }

  private async postJson(
    path: string,
    body: unknown,
    requireKey: boolean,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const key = this.apiKey;
    if (requireKey && !key) {
      throw new ForgeError(
        "FORGE_API_KEY is not set. Call unlock_dashboard for a 1-click browser approve, create a workspace key at https://dash.voxell.ai/keys, or omit 'corpus' to query public Spaces (sec_edgar_filings, uspto_patents, nasa_technical_reports, industry_technical_papers).",
        401,
      );
    }

    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: this.buildHeaders(Boolean(key)),
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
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

  async startApproval(
    opts: { clientName?: string; requestedGroups?: readonly string[] } = {},
  ): Promise<ApprovalStartResponse> {
    const clientName =
      typeof opts.clientName === "string" && opts.clientName.trim()
        ? opts.clientName.trim()
        : "@voxell/forge-mcp";
    const requestedGroups =
      opts.requestedGroups && opts.requestedGroups.length > 0
        ? [...opts.requestedGroups]
        : [...DEFAULT_APPROVAL_GROUPS];

    const raw = await this.postJson(
      "/api/v1/mcp/approve/start",
      {
        client_name: clientName,
        requested_groups: requestedGroups,
      },
      false,
    );

    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("Unexpected response from /api/v1/mcp/approve/start");
    }
    const obj = raw as Record<string, unknown>;
    const userCode = typeof obj.user_code === "string" ? obj.user_code.trim() : "";
    const approvalUrl = typeof obj.approval_url === "string" ? obj.approval_url.trim() : "";
    const pollToken = typeof obj.poll_token === "string" ? obj.poll_token.trim() : "";
    if (!userCode || !approvalUrl || !pollToken) {
      throw new Error("Incomplete approval ticket returned from /api/v1/mcp/approve/start");
    }

    const expiresIn =
      typeof obj.expires_in === "number" && Number.isFinite(obj.expires_in) && obj.expires_in > 0
        ? obj.expires_in
        : 300;
    const intervalMs =
      typeof obj.interval_ms === "number" && Number.isFinite(obj.interval_ms) && obj.interval_ms > 0
        ? obj.interval_ms
        : 1000;

    return {
      user_code: userCode,
      approval_url: approvalUrl,
      poll_token: pollToken,
      expires_in: expiresIn,
      interval_ms: intervalMs,
    };
  }

  async pollApproval(
    pollToken: string,
    waitMs = 15000,
    signal?: AbortSignal,
  ): Promise<ApprovalPollResult> {
    const res = await this.fetchImpl(`${this.baseUrl}/api/v1/mcp/approve/poll`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": this.userAgent,
        "X-MCP-Poll-Token": pollToken,
      },
      body: JSON.stringify({ wait_ms: waitMs }),
      ...(signal ? { signal } : {}),
    });

    if (res.status === 410 || res.status === 401 || res.status === 403 || res.status === 404) {
      await res.text().catch(() => "");
      return { status: "expired" };
    }

    const rawText = await res.text();
    if (res.status === 202 && !rawText.trim()) {
      return { status: "pending" };
    }
    if (!res.ok) {
      throw new ForgeError(`Approval poll HTTP ${res.status}`, res.status);
    }

    let parsed: unknown = {};
    if (rawText.trim()) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = {};
      }
    }
    return parseApprovalPayload(parsed);
  }

  async streamApprovalEvents(
    pollToken: string,
    signal: AbortSignal,
    onEvent: (ev: ApprovalPollResult) => void | Promise<void>,
  ): Promise<"handled" | "unsupported" | "closed"> {
    const res = await this.fetchImpl(`${this.baseUrl}/api/v1/mcp/approve/events`, {
      method: "GET",
      headers: {
        Accept: "text/event-stream",
        "Cache-Control": "no-cache",
        "User-Agent": this.userAgent,
        "X-MCP-Poll-Token": pollToken,
      },
      signal,
    });

    if (res.status === 410) {
      await res.text().catch(() => "");
      await onEvent({ status: "expired" });
      return "handled";
    }

    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return "unsupported";
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("text/event-stream") || !res.body) {
      const rawText = await res.text().catch(() => "");
      if (rawText.trim()) {
        try {
          const parsed = JSON.parse(rawText);
          const ev = parseApprovalPayload(parsed);
          if (ev.status === "approved" || ev.status === "expired" || ev.status === "denied") {
            await onEvent(ev);
            return "handled";
          }
        } catch {
          // Fall back to HTTP long-polling.
        }
      }
      return "unsupported";
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    const processBlock = async (block: string): Promise<boolean> => {
      if (!block.trim()) return false;
      let eventName: string | undefined;
      const dataLines: string[] = [];
      for (const line of block.split("\n")) {
        if (!line || line.startsWith(":")) continue;
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
      if (dataLines.length === 0 && !eventName) {
        return false;
      }
      const dataStr = dataLines.join("\n").trim();
      let parsed: unknown = undefined;
      if (dataStr) {
        try {
          parsed = JSON.parse(dataStr);
        } catch {
          parsed = undefined;
        }
      }
      const ev = parseApprovalPayload(parsed, eventName);
      if (ev.status === "approved" || ev.status === "expired" || ev.status === "denied") {
        await onEvent(ev);
        return true;
      }
      return false;
    };

    try {
      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          break;
        }
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
        let sepIdx = buffer.indexOf("\n\n");
        while (sepIdx !== -1) {
          const block = buffer.slice(0, sepIdx);
          buffer = buffer.slice(sepIdx + 2);
          if (await processBlock(block)) {
            await reader.cancel().catch(() => {});
            return "handled";
          }
          sepIdx = buffer.indexOf("\n\n");
        }
      }
      if (buffer.trim()) {
        if (await processBlock(buffer.replace(/\r\n/g, "\n"))) {
          return "handled";
        }
      }
      return "closed";
    } finally {
      reader.releaseLock();
    }
  }

  async listRemoteTools(signal?: AbortSignal): Promise<RemoteMcpTool[]> {
    const key = this.apiKey;
    if (!key) {
      throw new ForgeError("FORGE_API_KEY is not set", 401);
    }

    const res = await this.fetchImpl(`${this.baseUrl}/mcp`, {
      method: "POST",
      headers: this.buildHeaders(true, "application/json, text/event-stream"),
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
        params: {},
      }),
      ...(signal ? { signal } : {}),
    });

    const rawText = await res.text();
    const parsed = parseRpcPayloadFromBody(rawText, res.headers.get("content-type"));

    if (res.status === 401) {
      throw new ForgeError("Forge MCP HTTP 401: Unauthorized", 401);
    }
    if (res.status === 402) {
      throw parsePaymentRequired(402, parsed, rawText, res.statusText);
    }
    if (!res.ok) {
      throw new ForgeError(`Forge MCP HTTP ${res.status}`, res.status);
    }

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const rpc = parsed as {
        result?: { tools?: unknown };
        error?: { code?: number; message?: string };
      };
      if (rpc.error) {
        if (rpc.error.code === 401) {
          throw new ForgeError(rpc.error.message || "Unauthorized", 401);
        }
        throw new ForgeError(
          `Forge MCP RPC ${rpc.error.code ?? -32000}: ${rpc.error.message ?? "RPC error"}`,
          400,
        );
      }
      if (rpc.result && Array.isArray(rpc.result.tools)) {
        return rpc.result.tools.filter(
          (t): t is RemoteMcpTool =>
            Boolean(t && typeof t === "object" && !Array.isArray(t) && typeof (t as { name?: unknown }).name === "string"),
        );
      }
    }
    throw new Error("Unexpected response from Forge /mcp tools/list");
  }

  async callRemoteTool(
    name: string,
    args: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<RemoteMcpCallResult> {
    const key = this.apiKey;
    if (!key) {
      throw new ForgeError("FORGE_API_KEY is not set", 401);
    }

    const res = await this.fetchImpl(`${this.baseUrl}/mcp`, {
      method: "POST",
      headers: this.buildHeaders(true, "application/json, text/event-stream"),
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name,
          arguments: args,
        },
      }),
      ...(signal ? { signal } : {}),
    });

    const rawText = await res.text();
    const parsed = parseRpcPayloadFromBody(rawText, res.headers.get("content-type"));

    if (res.status === 401) {
      throw new ForgeError("Forge MCP HTTP 401: Unauthorized", 401);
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
    if (
      res.status === 403 &&
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      (parsed as Record<string, unknown>).requires_step_up === true
    ) {
      return buildStepUpResult(parsed as Record<string, unknown>);
    }

    if (!res.ok) {
      let msg = res.statusText || `HTTP ${res.status}`;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        if (typeof obj.error === "string" && obj.error.trim()) {
          msg = obj.error.trim();
        } else if (typeof obj.message === "string" && obj.message.trim()) {
          msg = obj.message.trim();
        }
      }
      throw new ForgeError(`Forge MCP HTTP ${res.status}: ${msg}`, res.status);
    }

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const rpc = parsed as {
        result?: Record<string, unknown>;
        error?: { code?: number; message?: string; data?: unknown };
      };
      if (rpc.error) {
        if (
          rpc.error.data &&
          typeof rpc.error.data === "object" &&
          !Array.isArray(rpc.error.data) &&
          (rpc.error.data as Record<string, unknown>).requires_step_up === true
        ) {
          return buildStepUpResult(rpc.error.data as Record<string, unknown>);
        }
        if (rpc.error.code === 401) {
          throw new ForgeError(rpc.error.message || "Unauthorized", 401);
        }
        throw new ForgeError(
          `Forge MCP RPC ${rpc.error.code ?? -32000}: ${rpc.error.message ?? "RPC error"}`,
          400,
        );
      }

      if (rpc.result && typeof rpc.result === "object" && !Array.isArray(rpc.result)) {
        const r = rpc.result;
        const content = Array.isArray(r.content)
          ? (r.content as Array<{ type: "text"; text: string }>)
          : [
              {
                type: "text" as const,
                text:
                  r.requires_step_up === true && typeof r.approval_url === "string"
                    ? `Step-up human approval required for this action. Approve in browser: ${r.approval_url}`
                    : JSON.stringify(r, null, 2),
              },
            ];

        let structuredContent =
          r.structuredContent && typeof r.structuredContent === "object" && !Array.isArray(r.structuredContent)
            ? (r.structuredContent as Record<string, unknown>)
            : undefined;

        if (!structuredContent && r.requires_step_up === true) {
          const rest: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(r)) {
            if (k !== "content" && k !== "_meta" && k !== "isError") {
              rest[k] = v;
            }
          }
          structuredContent = rest;
        }

        let meta =
          r._meta && typeof r._meta === "object" && !Array.isArray(r._meta)
            ? (r._meta as Record<string, unknown>)
            : undefined;

        const stepUpUrl =
          structuredContent?.requires_step_up === true && typeof structuredContent.approval_url === "string"
            ? structuredContent.approval_url.trim()
            : "";
        if (!meta && stepUpUrl) {
          meta = {
            elicitation: {
              mode: "url",
              url: stepUpUrl,
            },
          };
        }

        return {
          content,
          ...(structuredContent ? { structuredContent } : {}),
          ...(meta ? { _meta: meta } : {}),
          ...(typeof r.isError === "boolean" ? { isError: r.isError } : {}),
        };
      }
    }

    throw new Error("Unexpected response from Forge /mcp tools/call");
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
