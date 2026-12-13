# @voxell/forge-mcp

[![AI Docs Truth](https://api.voxell.ai/badge/voxell.ai.svg)](https://voxell.ai/audit/voxell-ai/)
[![VoxellInc/forge-mcp MCP server](https://glama.ai/mcp/servers/VoxellInc/forge-mcp/badges/score.svg)](https://glama.ai/mcp/servers/VoxellInc/forge-mcp)
[![Voxell Forge MCP connector](https://glama.ai/mcp/connectors/ai.voxell/forge/badges/score.svg)](https://glama.ai/mcp/connectors/ai.voxell/forge)
[![npm version](https://img.shields.io/npm/v/@voxell/forge-mcp)](https://www.npmjs.com/package/@voxell/forge-mcp)
[![MCP Registry](https://img.shields.io/badge/MCP_Registry-ai.voxell%2Fforge-0d6b4a)](https://registry.modelcontextprotocol.io)
[![OpenVEX Verified](https://app.vciy.com/badge/openvex.svg)](https://vciy.com/verify)
[![Live CISA KEV](https://app.vciy.com/badge/kev.svg)](https://vciy.com/kev)

**Model Context Protocol (MCP)**, **Agent2Agent (A2A)**, and **ZeroClick Agentic Commerce** retrieval server for **[Voxell Forge](https://voxell.ai/forge/)** (`v0.2.1`, registry ID `ai.voxell/forge`): Context7-compatible universal library and compliance resolver (`resolve_library_id` + `query_verified_docs`), cited document answers, cross-document contradiction X-Ray audits, side-by-side retrieval bake-offs, keyless public [Atlas Spaces](https://voxell.ai/atlas/), and OpenAI-compatible `Turbo`, `Preon`, and `Pro` vector embeddings.

Works immediately with **zero API key** via Remote Streamable HTTP (`https://api.voxell.ai/mcp/try`) or local stdio (`npx -y @voxell/forge-mcp`). Add a free `FORGE_API_KEY` from [dash.voxell.ai/keys](https://dash.voxell.ai/keys) or self-provision autonomously via [agents.voxell.ai](https://agents.voxell.ai/llms.txt) to query private corpora and generate `Turbo` (`1024d`, `$0` sandbox, no card), `Preon` (`384d` + Smart Dictionary, `$0.04/1M` tokens, paid default), or `Pro` (`2560d` Matryoshka, `$0.12/1M` tokens) embeddings.

## 1-Click & Zero-Install Remote Streamable HTTP MCP

[![Add Remote HTTP MCP to Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](cursor://anysphere.cursor-deeplink/mcp/install?name=voxell-forge&config=eyJ1cmwiOiJodHRwczovL2FwaS52b3hlbGwuYWkvbWNwL3RyeSJ9)
[![Install Remote HTTP in VS Code](https://img.shields.io/badge/VS_Code-Install_Remote_HTTP-0098FF?style=flat-square&logo=visualstudiocode&logoColor=white)](vscode:mcp/install?%7B%22name%22%3A%22voxell-forge%22%2C%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fapi.voxell.ai%2Fmcp%2Ftry%22%7D)

Connect **OpenAI Codex CLI**, **Claude Code**, **Cursor**, **Google Antigravity**, **Windsurf**, or **VS Code** directly over Streamable HTTP with zero local install:

```bash
# OpenAI Codex CLI (keyless trial: Atlas docs resolver, X-Ray audits & bake-offs)
codex mcp add voxell-forge --url https://api.voxell.ai/mcp/try

# OpenAI Codex CLI (authenticated private corpora & embeddings)
codex mcp add voxell-forge --url https://api.voxell.ai/mcp --bearer-token-env-var FORGE_API_KEY

# Claude Code (keyless trial, zero signup)
claude mcp add --transport http voxell-forge https://api.voxell.ai/mcp/try

# Claude Code (authenticated private corpora & Spaces)
claude mcp add --transport http voxell-forge https://api.voxell.ai/mcp \
  --header "Authorization: Bearer $FORGE_API_KEY"

# Direct Public Atlas Space MCP (for example NASA Technical Reports or Model Context Protocol spec)
claude mcp add --transport http forge-nasa https://api.voxell.ai/s/nasa_technical_reports/mcp
```

### Google Antigravity (`mcp_config.json`), Cursor, Windsurf & VS Code (`mcp.json`)

```json
{
  "mcpServers": {
    "voxell-forge": {
      "url": "https://api.voxell.ai/mcp/try"
    }
  }
}
```

For authenticated private corpora (`https://api.voxell.ai/mcp`), pass `"headers": { "Authorization": "Bearer fk_..." }`. Every public [Voxell Atlas Space](https://voxell.ai/atlas/) also exposes a dedicated keyless Streamable HTTP MCP endpoint at `https://api.voxell.ai/s/{slug}/mcp` (see [Forge Recipes](https://voxell.ai/forge/recipes/) for multi-agent patterns).

## Agentic Commerce: Autonomous Agent Provisioning (`ZeroClick`)

Autonomous coding and research agents can discover plans, self-provision API credentials, and settle usage programmatically without human OAuth loops:

- **Agent Storefront Guide (`llms.txt`):** [https://agents.voxell.ai/llms.txt](https://agents.voxell.ai/llms.txt)
- **Machine-Readable Catalog & OpenAPI Manifest:** [https://agents.voxell.ai/manifest.json](https://agents.voxell.ai/manifest.json)
- **Well-Known Agent Commerce Discovery:** [https://voxell.ai/.well-known/agent-commerce.json](https://voxell.ai/.well-known/agent-commerce.json)
- **Self-Provisioned Plans:** Agents can provision **Free** (`$0`, `50` cited answers/mo, `250 MB` ephemeral storage) or upgrade to **Builder** (`$19/mo` annual / `$24/mo` monthly, `1,500` cited answers/mo, `Preon 384d` + Neural Rerank, `5 GB` persistent storage, `3` Smart Folders), **Team** (`$99/mo` annual / `$129/mo` monthly, `10,000` cited answers/mo, `25 GB`, `Max` neural reranking + Coherence conflicts API), or **Scale** (`$349/mo` annual / `$449/mo` monthly, `35,000` cited answers/mo, `100 GB`, Hosted Context Firewall) via `x402` (`USDC` on Base), `MPP`, Stripe Shared Payment Tokens (`spt_`), or hosted human checkout handoff (`{"checkout": true}`).
- **Authorization Headers:** Send `Authorization: Bearer <fk_key>` on standard REST and MCP calls. During `402` purchase settlement where `Authorization` carries a payment credential (`spt_...`), present the agent token in `ZC-Agent-Authorization: Bearer <fk_key>`.

## Local Stdio Quickstart (`npx -y @voxell/forge-mcp`)

[![Add Stdio to Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](cursor://anysphere.cursor-deeplink/mcp/install?name=forge&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsIkB2b3hlbGwvZm9yZ2UtbWNwIl19)
[![Install Stdio in VS Code](https://img.shields.io/badge/VS_Code-Install_Stdio-0098FF?style=flat-square&logo=visualstudiocode&logoColor=white)](vscode:mcp/install?%7B%22name%22%3A%22forge%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22%40voxell%2Fforge-mcp%22%5D%7D)

```bash
# Claude Code (stdio, keyless out of the box)
claude mcp add-json voxell-forge '{"command":"npx","args":["-y","@voxell/forge-mcp"]}'
```

Standard `mcpServers` stdio configuration for Claude Desktop, Cursor, Google Antigravity, Cline, Windsurf, and Zed:

```json
{
  "mcpServers": {
    "forge": {
      "command": "npx",
      "args": ["-y", "@voxell/forge-mcp"],
      "env": {
        "FORGE_API_KEY": "optional-key-from-dash.voxell.ai-or-agents.voxell.ai"
      }
    }
  }
}
```

## 8 MCP Tools Provided

| Tool | Auth | Description |
|------|------|-------------|
| `resolve_library_id` | Keyless | Fuzzy-matches natural language framework, cloud, or compliance standard names (`nextjs`, `tailwind`, `cloudflare workers`, `stripe`, `google adk`, `hipaa`, `nist`, `soc2`, `eu ai act`, `voxell`) against all indexed public [Voxell Atlas Spaces](https://voxell.ai/atlas/). |
| `query_verified_docs` | Keyless | Runs cited retrieval and grounded answer generation (`Pro 2560d` + `0.8849` `Max` rerank + Coherence conflict check) over any public Atlas Space returned by `resolve_library_id`. |
| `forge_xray_audit` | Keyless | Calls `POST https://api.voxell.ai/api/v1/agent/xray` to audit up to 10 documents or public HTTPS URLs for cross-document contradictions, RAG readiness score, Aggarwal GEO citation density, and Token Firewall deflation. Returns top findings plus a 24h `claim_url`. |
| `forge_bakeoff_compare` | Keyless | Calls `POST https://api.voxell.ai/api/v1/agent/bakeoff` to run side-by-side vanilla unconditioned cosine vs Voxell Forge conditioned (`C_corpus`) + Play 1 AMQ + `0.8849` neural reranking + Context Firewall span pruning. |
| `search_verified_docs` | Keyless or `FORGE_API_KEY` | Searches verified passages with exact source citations. Queries private `corpus` when `FORGE_API_KEY` is set, or queries any public Space via `https://api.voxell.ai/s/{space}/mcp` (defaults to `nasa_technical_reports` when keyless). |
| `ask_cited_answer` | Keyless or `FORGE_API_KEY` | Synthesizes a grounded answer with numbered inline citations strictly from verified passages in a private `corpus` or keyless public `space`. |
| `embed` | `FORGE_API_KEY` | Generates L2-normalized embeddings with `turbo` (`1024d`, `$0` sandbox, default), `preon` (`384d`, `$0.04/1M` tokens, Smart Dictionary default), or `pro` (`2560d`, `$0.12/1M` tokens, Matryoshka `256..2560`). |
| `list_models_and_spaces` | Keyless | Lists active `turbo`, `preon`, and `pro` embedding models, `max` two-stage neural reranking (`0.8849 nDCG@10`, `75.93% Strict@1`), Coherence conflict detection (`GET /v1/answers/{corpus}/conflicts`), and keyless public Spaces (`voxell_forge_docs`, `nasa_technical_reports`, `sec_edgar`, `uspto_patents`, `arxiv_papers`). |

When a metered call reaches monthly plan allowance (`HTTP 402`), `@voxell/forge-mcp` fails closed with zero surprise overages and surfaces the structured `claim_url` and `checkout_url` in both tool text and `structuredContent`.

## Measured Retrieval, Embeddings & Sovereign VPC

- **Two-Stage Neural Reranking (`Max`):** `0.8849 nDCG@10` and `75.93% Strict@1` with `C_corpus` zero-LLM ingest dialect conditioning (`99.04% Recall@20` on `Pro` `2560d`).
- **Coherence Contradiction Holds:** Pre-query cross-document contradiction detection via `GET /v1/answers/{corpus}/conflicts` and keyless `forge_xray_audit` (see [embedding negation & version conflict analysis](https://voxell.ai/optimize/embedding-negation-polarity-version-conflict/)).
- **Model Provenance:** Ingot-8B-R3, whose weights serve Forge's Ultra tier, scored `75.98` Mean (Task) across the 41 MTEB English v2 tasks. When MTEB published its results in June 2026, that was, to our knowledge, the #1 score among English embedding models developed in the US ([model card](https://huggingface.co/JCorners/Ingot-8B-R3)). The Ultra API reads up to 2,048 tokens per input, so API results can differ from the benchmark run. See also the [public retrieval receipts](https://voxell.ai/retrieval/).
- **OpenAI-Compatible Embeddings:** Point any OpenAI SDK at `https://api.voxell.ai/v1` with `turbo` (`1024d`, `$0` sandbox), `preon` (`384d` + Smart Dictionary, `$0.04/1M` tokens, `6.67x` smaller storage footprint than `2560d`), or `pro` (`2560d` server-side L2-normalized Matryoshka `256..2560`, `$0.12/1M` tokens, compatible with [`pgvector` `< 2000d` HNSW limits](https://voxell.ai/errors/pgvector-column-cannot-have-more-than-2000-dimensions/)).
- **Forge Local Sovereign VPC:** Deploys inside your customer VPC on a single-GPU instance (`< 14 GB` VRAM footprint, `$9,995/yr` Dev / `$29,995/yr` Prod) with zero data egress and unmetered queries.

## 2026 Retrieval, Embedding & MCP TCO Comparison

| Platform / Model | Vector Dimensions & Pricing | Neural Reranking & Contradiction Gate | MCP / A2A Token Deflation | Sovereign Customer VPC Option |
| --- | --- | --- | --- | --- |
| **Voxell Forge** | `Turbo 1024d $0`; `Preon 384d $0.04/1M`; `Pro 2560d $0.12/1M` (server L2 MRL `256..2560`) | Built-in `Max` rerank (`0.8849 nDCG@10`, `75.93% Strict@1`) + Coherence conflict holds | `>85%` MCP token deflation via [Context Firewall](https://voxell.ai/compare/mcp-token-firewall/) | `< 14 GB` single-GPU Sovereign VPC (`$9,995/yr` Dev / `$29,995/yr` Prod, zero egress) |
| **OpenAI `text-embedding-3-large`** | `3072d` at `$0.13/1M` tokens (`8,191` token window) | Embedding API only; requires external reranker and custom conflict logic | Raw chunk stuffing unless custom middleware added | Cloud SaaS API only |
| **Google `gemini-embedding-001`** | `3072d` at `$0.15/1M` tokens (`2,048` token hard window; [manual L2 norm required `< 3072d`](https://voxell.ai/errors/gemini-embedding-001-mrl-unnormalized-cosine-drift/)) | Embedding API only; separate Vertex Ranking API billed per query | Raw chunk stuffing | Cloud SaaS API only |
| **Cohere Embed / Rerank v3.5** | `1024d` at `$0.10/1M` tokens + Rerank v3.5 at `$2.00 / 1,000` searches | Two metered network hops; per-search rerank tax scales linearly with traffic | Full chunk payloads sent to reranker | Private deployment requires enterprise custom contract |
| **Pinecone Serverless** | Storage (`$0.33/GB-mo`) + Read/Write Units billed separately from embeddings | Add-on hosted reranking billed per request; no pre-synthesis contradiction hold | Returns raw stored metadata chunks | Cloud-managed multi-tenant or enterprise BYOC |
| **Vertex AI Search** | Per-GiB index storage + per-1,000 query charges (standard + enterprise tiers) | Managed black-box ranking; no deterministic cross-doc conflict hold receipt | Managed extractive segments | GCP-locked managed service |
| **Upstash Context7** | Public library docs lookup | Public open-source docs focus; no private `C_corpus` subspace conditioning | Full Markdown snippet injection | Hosted multi-tenant SaaS |

## Environment Variables

| Variable | Required | Default | Notes |
|----------|----------|---------|-------|
| `FORGE_API_KEY` | Optional | empty | Required only for private `corpus` queries and `embed`. Create a free key at [dash.voxell.ai/keys](https://dash.voxell.ai/keys) or via [agents.voxell.ai](https://agents.voxell.ai/llms.txt). |
| `FORGE_BASE_URL` | Optional | `https://api.voxell.ai` | Override for `Forge Local` single-GPU Sovereign VPC appliances (also reads `FORGE_API_URL`). |

## Developer Hubs, Recipes, Troubleshooting & Companion Security MCP

- **Voxell Forge Platform & Recipes:** [https://voxell.ai/forge/](https://voxell.ai/forge/) | [https://voxell.ai/forge/recipes/](https://voxell.ai/forge/recipes/)
- **Voxell Atlas Public Knowledge Spaces (`/s/{slug}/mcp`):** [https://voxell.ai/atlas/](https://voxell.ai/atlas/) ([MCP Spec](https://voxell.ai/atlas/model-context-protocol/), [Cloudflare Workers](https://voxell.ai/atlas/cloudflare-workers/), [SOC 2](https://voxell.ai/atlas/soc2-trust-criteria/), [EU AI Act](https://voxell.ai/atlas/eu-ai-act/))
- **AI Documentation Truth Audit (`108` Developer Docs Ranked):** [https://voxell.ai/audit/](https://voxell.ai/audit/)
- **Production Vector & Embedding Error Reference:** [https://voxell.ai/errors/](https://voxell.ai/errors/)
- **Vector & RAG Engineering Optimization Guides:** [https://voxell.ai/optimize/](https://voxell.ai/optimize/)
- **Architecture & TCO Comparisons:** [https://voxell.ai/compare/](https://voxell.ai/compare/)
- **Interactive Calculators & Developer Tools:** [https://voxell.ai/tools/](https://voxell.ai/tools/) ([MCP Token Cost Calculator](https://voxell.ai/tools/mcp-agent-token-cost-calculator/), [Vector TCO Calculator](https://voxell.ai/tools/vector-calculator/))
- **Ingot-8B-R3 Architecture Notes:** [https://voxell.ai/engineering/ingot_poured/](https://voxell.ai/engineering/ingot_poured/)
- **Open Engineering, Benchmarks & MCP Hub:** [https://voxellinc.github.io](https://voxellinc.github.io) | [MCP Setup Guide](https://voxellinc.github.io/mcp/) | [arXiv Retrieval Benchmark](https://voxell.ai/retrieval/arxiv-papers/)
- **Companion Vulnerability & VEX MCP (`ai.voxell/vciy`):** [Live CISA KEV](https://vciy.com/kev), [CycloneDX / OpenVEX Audit Gate](https://vciy.com/vex), [Vesper Sovereign AI](https://vciy.com/vesper), and [Vulnerability Decision Records](https://vciy.com/vdr) ([`VoxellInc/vciy-mcp`](https://github.com/VoxellInc/vciy-mcp), storefront [agents.vciy.com](https://agents.vciy.com/manifest.json))
- **Frontier Empirical Leaderboards & Receipt Verifier:** [Voxell Contradiction & MCP Leaderboard](https://voxell.ai/leaderboard/) | [VCIY CVE, KEV & OpenVEX Safety Leaderboard](https://vciy.com/leaderboard) | [Client-Side OpenVEX & SHA-256 Verifier](https://vciy.com/verify)

## Terms and Warranty

Using the Voxell Forge API and MCP endpoints through this package is governed by the [Voxell Terms of Service](https://voxell.ai/terms/) and [Privacy Policy](https://voxell.ai/privacy/). This package, Forge and their output are provided as is, without warranty of any kind: answers, citations and retrieval results can be wrong or incomplete, so check them before you rely on them.

## Citation & License

Cite via [`CITATION.cff`](CITATION.cff). MIT License. Copyright (c) 2026 Voxell, Inc.
