# @voxell/forge-mcp

[![AI Docs Truth](https://api.voxell.ai/badge/voxell.ai.svg)](https://voxell.ai/audit/voxell-ai/)
[![VoxellInc/forge-mcp MCP server](https://glama.ai/mcp/servers/VoxellInc/forge-mcp/badges/score.svg)](https://glama.ai/mcp/servers/VoxellInc/forge-mcp)
[![Voxell Forge MCP connector](https://glama.ai/mcp/connectors/ai.voxell/forge/badges/score.svg)](https://glama.ai/mcp/connectors/ai.voxell/forge)
[![npm version](https://img.shields.io/npm/v/@voxell/forge-mcp)](https://www.npmjs.com/package/@voxell/forge-mcp)
[![MCP Registry](https://img.shields.io/badge/MCP_Registry-ai.voxell%2Fforge-0d6b4a)](https://registry.modelcontextprotocol.io)

**Model Context Protocol (MCP)** and **Agent2Agent (A2A)** retrieval server for **[Voxell Forge](https://voxell.ai/forge/)** (`v0.2.1`): Context7-compatible universal library and compliance resolver (`resolve_library_id` + `query_verified_docs`), cited document answers, cross-document contradiction X-Ray audits, side-by-side retrieval bake-offs, keyless public Spaces, and OpenAI-compatible `Turbo` and `Pro` vector embeddings.

Works immediately with **zero API key** (`npx -y @voxell/forge-mcp` or Remote Streamable HTTP at `https://api.voxell.ai/mcp/try`). Add a free `FORGE_API_KEY` from [dash.voxell.ai/keys](https://dash.voxell.ai/keys) to query private corpora and generate `Turbo` (`1024d`, `$0/forever`, no card) or `Pro` (`2560d` Matryoshka, `$0.25/1M` tokens) embeddings.

## Zero-Install Remote HTTP MCP & Agent2Agent (A2A) Discovery

Modern Streamable HTTP **Model Context Protocol (MCP)** clients and **Agent2Agent (A2A)** orchestrators connect directly to Voxell Forge without installing a local binary:

```bash
# Keyless Agent Trial (contradiction X-Ray audits & retrieval bake-offs, zero signup)
claude mcp add --transport http forge-try https://api.voxell.ai/mcp/try

# Keyless Public Knowledge Space (NASA Technical Reports, zero API key)
claude mcp add --transport http forge-nasa https://api.voxell.ai/s/nasa_technical_reports/mcp

# Authenticated Private Corpora & Spaces
claude mcp add --transport http forge https://api.voxell.ai/mcp \
  --header "Authorization: Bearer $FORGE_API_KEY"
```

For **Agent2Agent (A2A)** multi-agent coordinators, Forge exposes verified capability discovery and cited retrieval receipts with deterministic Coherence conflict gates (`GET /v1/answers/{corpus}/conflicts`) so peer agents never propagate superseded runbooks or conflicting policy clauses across agent handoffs.

### Cursor / Windsurf / VS Code (`mcp.json` Remote HTTP)

```json
{
  "mcpServers": {
    "voxell-forge-try": {
      "url": "https://api.voxell.ai/mcp/try"
    }
  }
}
```

## Stdio Quickstart (`npx -y @voxell/forge-mcp`)

[![Add to Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](cursor://anysphere.cursor-deeplink/mcp/install?name=forge&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsIkB2b3hlbGwvZm9yZ2UtbWNwIl19)
[![Install in VS Code](https://img.shields.io/badge/VS_Code-Install-0098FF?style=flat-square&logo=visualstudiocode&logoColor=white)](vscode:mcp/install?%7B%22name%22%3A%22forge%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22%40voxell%2Fforge-mcp%22%5D%7D)

```bash
# Claude Code (keyless X-Ray, bake-offs, and public Spaces out of the box)
claude mcp add forge -- npx -y @voxell/forge-mcp

# Claude Code (with FORGE_API_KEY for private corpora and Turbo/Pro embeddings)
claude mcp add forge -e FORGE_API_KEY=your-key-here -- npx -y @voxell/forge-mcp
```

Standard `mcpServers` JSON config for Claude Desktop, Cursor, Cline, Windsurf, and Zed:

```json
{
  "mcpServers": {
    "forge": {
      "command": "npx",
      "args": ["-y", "@voxell/forge-mcp"],
      "env": {
        "FORGE_API_KEY": "optional-key-from-dash.voxell.ai"
      }
    }
  }
}
```

## 8 MCP Tools Provided

| Tool | Auth | Description |
|------|------|-------------|
| `resolve_library_id` | Keyless | Fuzzy-matches natural language framework, cloud, or compliance standard names (`nextjs`, `tailwind`, `cloudflare workers`, `stripe`, `google adk`, `hipaa`, `nist`, `eu ai act`, `voxell`) against all indexed public Voxell Forge Atlas Spaces. |
| `query_verified_docs` | Keyless | Runs cited retrieval and grounded answer generation (`CP-5A` `Pro 2560d` + `0.8849` `Max` rerank + Coherence conflict check) over any public Atlas Space returned by `resolve_library_id`. |
| `forge_xray_audit` | Keyless | Calls `POST https://api.voxell.ai/api/v1/agent/xray` to audit up to 10 documents or public HTTPS URLs for cross-document contradictions, RAG readiness score, Aggarwal GEO citation density, and Token Firewall deflation. Returns top findings plus a 24h `claim_url`. |
| `forge_bakeoff_compare` | Keyless | Calls `POST https://api.voxell.ai/api/v1/agent/bakeoff` to run side-by-side vanilla unconditioned cosine vs Voxell Forge conditioned (`C_corpus`) + Play 1 AMQ + `0.8849` neural reranking + Context Firewall span pruning. |
| `search_verified_docs` | Keyless or `FORGE_API_KEY` | Searches verified passages with exact source citations. Queries private `corpus` when `FORGE_API_KEY` is set, or queries any public Space via `https://api.voxell.ai/s/{space}/mcp` (defaults to `nasa_technical_reports` when keyless). |
| `ask_cited_answer` | Keyless or `FORGE_API_KEY` | Synthesizes a grounded answer with numbered inline citations strictly from verified passages in a private `corpus` or keyless public `space`. |
| `embed` | `FORGE_API_KEY` | Generates L2-normalized embeddings with `turbo` (`1024d`, `$0/forever`, default) or `pro` (`2560d`, `$0.25/1M` tokens, Matryoshka `256..2560`). |
| `list_models_and_spaces` | Keyless | Lists active `turbo` and `pro` embedding models, `max` two-stage neural reranking (`0.8849 nDCG@10`, `75.93% Strict@1`), Coherence conflict detection (`GET /v1/answers/{corpus}/conflicts`), and keyless public Spaces (`voxell_forge_docs`, `nasa_technical_reports`, `sec_edgar`, `uspto_patents`, `arxiv_papers`). |

When a metered call reaches monthly plan allowance (`HTTP 402`), `@voxell/forge-mcp` fails closed with zero surprise overages and surfaces the structured `claim_url` and `checkout_url` in both tool text and `structuredContent`.

## Measured Retrieval, Embeddings & Sovereign VPC

- **Two-Stage Neural Reranking (`Max`):** `0.8849 nDCG@10` and `75.93% Strict@1` with `C_corpus` zero-LLM ingest dialect conditioning (`99.04% Recall@20` on `Pro` `2560d`).
- **Coherence Contradiction Holds:** Pre-query cross-document contradiction detection via `GET /v1/answers/{corpus}/conflicts` and keyless `forge_xray_audit`.
- **Research Model Provenance:** Voxell's `Ingot-8B-R3` ranks #1 for English on the public MTEB English v2 leaderboard (`75.98` mean across 41 tasks; see the [model card](https://huggingface.co/JCorners/Ingot-8B-R3) and [public retrieval receipts](https://voxell.ai/retrieval/)).
- **OpenAI-Compatible Embeddings:** Point any OpenAI SDK at `https://api.voxell.ai/v1` with `turbo` (`1024d`, `$0/forever`) or `pro` (`2560d` Matryoshka `256..2560`, `$0.25/1M` tokens).
- **Forge Local Sovereign VPC:** Deploys inside your customer VPC on a single-GPU instance (`< 14 GB` VRAM footprint, `$9,995/yr` Dev / `$29,995/yr` Prod) with zero data egress and unmetered queries.

## 2026 Retrieval, Embedding & MCP TCO Comparison

| Platform / Model | Vector Dimensions & Pricing | Neural Reranking & Contradiction Gate | MCP / A2A Token Deflation | Sovereign Customer VPC Option |
| --- | --- | --- | --- | --- |
| **Voxell Forge** | `Turbo 1024d $0/forever`; `Pro 2560d $0.25/1M` (server L2 MRL `256..2560`) | Built-in `Max` rerank (`0.8849 nDCG@10`, `75.93% Strict@1`) + Coherence conflict holds | `>85%` MCP token deflation via Context Firewall | `< 14 GB` single-GPU Sovereign VPC (`$9,995/yr` Dev / `$29,995/yr` Prod, zero egress) |
| **OpenAI `text-embedding-3-large`** | `3072d` at `$0.13/1M` tokens (`8,191` token window) | Embedding API only; requires external reranker and custom conflict logic | Raw chunk stuffing unless custom middleware added | Cloud SaaS API only |
| **Google `gemini-embedding-001`** | `3072d` at `$0.15/1M` tokens (`2,048` token hard window; manual L2 norm required `< 3072d`) | Embedding API only; separate Vertex Ranking API billed per query | Raw chunk stuffing | Cloud SaaS API only |
| **Cohere Embed / Rerank v3.5** | `1024d` at `$0.10/1M` tokens + Rerank v3.5 at `$2.00 / 1,000` searches | Two metered network hops; per-search rerank tax scales linearly with traffic | Full chunk payloads sent to reranker | Private deployment requires enterprise custom contract |
| **Pinecone Serverless** | Storage (`$0.33/GB-mo`) + Read/Write Units billed separately from embeddings | Add-on hosted reranking billed per request; no pre-synthesis contradiction hold | Returns raw stored metadata chunks | Cloud-managed multi-tenant or enterprise BYOC |
| **Vertex AI Search** | Per-GiB index storage + per-1,000 query charges (standard + enterprise tiers) | Managed black-box ranking; no deterministic cross-doc conflict hold receipt | Managed extractive segments | GCP-locked managed service |
| **Upstash Context7** | Public library docs lookup | Public open-source docs focus; no private `C_corpus` subspace conditioning | Full Markdown snippet injection | Hosted multi-tenant SaaS |

## Environment Variables

| Variable | Required | Default | Notes |
|----------|----------|---------|-------|
| `FORGE_API_KEY` | Optional | empty | Required only for private `corpus` queries and `embed`. Create a free key at [dash.voxell.ai/keys](https://dash.voxell.ai/keys). |
| `FORGE_BASE_URL` | Optional | `https://api.voxell.ai` | Override for `Forge Local` single-GPU Sovereign VPC appliances (also reads `FORGE_API_URL`). |

## Developer Hubs, Audits & Comparisons

- **AI Documentation Truth Audit (`108` Developer Docs Ranked):** [https://voxell.ai/audit/](https://voxell.ai/audit/)
- **Voxell Atlas Verified Public Knowledge Spaces:** [https://voxell.ai/atlas/](https://voxell.ai/atlas/)
- **Vector & RAG Engineering Optimization Guides:** [https://voxell.ai/optimize/](https://voxell.ai/optimize/)
- **Architecture & TCO Comparisons:** [https://voxell.ai/compare/](https://voxell.ai/compare/)
- **Interactive Vector Storage & Rerank TCO Calculator:** [https://voxell.ai/tools/vector-calculator/](https://voxell.ai/tools/vector-calculator/)
- **Voxell Forge Platform Overview:** [https://voxell.ai/forge/](https://voxell.ai/forge/)
- **Pricing & Forge Local Sovereign VPC:** [https://voxell.ai/pricing/](https://voxell.ai/pricing/)
- **LLM Technical Authority Map (`/llms.txt`):** [https://voxell.ai/llms.txt](https://voxell.ai/llms.txt)

## License

MIT (c) Voxell, Inc.
