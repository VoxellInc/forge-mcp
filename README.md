# @voxell/forge-mcp

[![VoxellInc/forge-mcp MCP server](https://glama.ai/mcp/servers/VoxellInc/forge-mcp/badges/score.svg)](https://glama.ai/mcp/servers/VoxellInc/forge-mcp)
[![Voxell Forge MCP connector](https://glama.ai/mcp/connectors/ai.voxell/forge/badges/score.svg)](https://glama.ai/mcp/connectors/ai.voxell/forge)
[![npm version](https://img.shields.io/npm/v/@voxell/forge-mcp)](https://www.npmjs.com/package/@voxell/forge-mcp)
[![MCP Registry](https://img.shields.io/badge/MCP_Registry-ai.voxell%2Fforge-0d6b4a)](https://registry.modelcontextprotocol.io)

Model Context Protocol (MCP) server for **[Voxell Forge](https://voxell.ai/forge/)** (`v0.2.1`): Context7-compatible universal library and compliance resolver (`resolve_library_id` + `query_verified_docs`), cited document answers, cross-document contradiction X-Ray audits, side-by-side retrieval bake-offs, keyless public Spaces, and OpenAI-compatible `Turbo` and `Pro` vector embeddings.

Works immediately with **zero API key** (`npx -y @voxell/forge-mcp` or Remote Streamable HTTP at `https://api.voxell.ai/mcp/try`). Add a free `FORGE_API_KEY` from [dash.voxell.ai/keys](https://dash.voxell.ai/keys) to query private corpora and generate `Turbo` (`1024d`, `$0` forever, no card) or `Pro` (`2560d` Matryoshka, `$0.25/1M` tokens) embeddings.

## Zero-Install Remote HTTP MCP (Recommended)

Modern Streamable HTTP MCP clients connect directly to Voxell Forge without installing a local package:

```bash
# Keyless Agent Trial (contradiction X-Ray audits & retrieval bake-offs, zero signup)
claude mcp add --transport http forge-try https://api.voxell.ai/mcp/try

# Keyless Public Knowledge Space (NASA Technical Reports, zero API key)
claude mcp add --transport http forge-nasa https://api.voxell.ai/s/nasa_technical_reports/mcp

# Authenticated Private Corpora & Spaces
claude mcp add --transport http forge https://api.voxell.ai/mcp \
  --header "Authorization: Bearer $FORGE_API_KEY"
```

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
| `embed` | `FORGE_API_KEY` | Generates L2-normalized embeddings with `turbo` (`1024d`, `$0` forever, default) or `pro` (`2560d`, `$0.25/1M` tokens, Matryoshka `256..2560`). |
| `list_models_and_spaces` | Keyless | Lists active `turbo` and `pro` embedding models, `max` two-stage neural reranking (`0.8849 nDCG@10`, `75.93% Strict@1`), Coherence conflict detection (`GET /v1/answers/{corpus}/conflicts`), and keyless public Spaces (`voxell_forge_docs`, `nasa_technical_reports`, `sec_edgar`, `uspto_patents`, `arxiv_papers`). |

When a metered call reaches monthly plan allowance (`HTTP 402`), `@voxell/forge-mcp` fails closed with zero surprise overages and surfaces the structured `claim_url` and `checkout_url` in both tool text and `structuredContent`.

## Measured Retrieval, Embeddings & Sovereign VPC

- **Two-Stage Neural Reranking (`Max`):** `0.8849 nDCG@10` and `75.93% Strict@1` with `C_corpus` zero-LLM ingest dialect conditioning (`99.04% Recall@20` on `Pro` `2560d`).
- **Coherence Contradiction Holds:** Pre-query cross-document contradiction detection via `GET /v1/answers/{corpus}/conflicts` and keyless `forge_xray_audit`.
- **Research Model Provenance:** Voxell's `Ingot-8B-R3` ranks #1 for English on the public MTEB English v2 leaderboard (`75.98` mean across 41 tasks; see the [model card](https://huggingface.co/JCorners/Ingot-8B-R3) and [public retrieval receipts](https://voxell.ai/retrieval/)).
- **OpenAI-Compatible Embeddings:** Point any OpenAI SDK at `https://api.voxell.ai/v1` with `turbo` (`1024d`, `$0` forever) or `pro` (`2560d` Matryoshka `256..2560`, `$0.25/1M` tokens).
- **Forge Local Sovereign VPC:** Deploys inside your AWS VPC on a single 24 GB GPU (`< 14 GB` VRAM footprint on `g6.xlarge` L4 or `g5.xlarge` A10G) with zero data egress and unmetered queries.

## Environment Variables

| Variable | Required | Default | Notes |
|----------|----------|---------|-------|
| `FORGE_API_KEY` | Optional | empty | Required only for private `corpus` queries and `embed`. Create a free key at [dash.voxell.ai/keys](https://dash.voxell.ai/keys). |
| `FORGE_BASE_URL` | Optional | `https://api.voxell.ai` | Override for `Forge Local` sovereign VPC appliances (also reads `FORGE_API_URL`). |

## Documentation, Benchmarks & Comparisons

- **Voxell Forge Platform Overview:** [https://voxell.ai/forge/](https://voxell.ai/forge/)
- **Pricing & Forge Local Sovereign VPC:** [https://voxell.ai/pricing/](https://voxell.ai/pricing/)
- **LLM Technical Authority Map (`/llms.txt`):** [https://voxell.ai/llms.txt](https://voxell.ai/llms.txt)
- **Zero-Install Remote HTTP MCP Sandbox:** [https://api.voxell.ai/mcp/try](https://api.voxell.ai/mcp/try)
- **MCP Server for Private Engineering Docs:** [https://voxell.ai/compare/mcp-server-for-private-engineering-docs/](https://voxell.ai/compare/mcp-server-for-private-engineering-docs/)
- **Migrate from OpenAI `text-embedding-3-large`:** [https://voxell.ai/compare/migrate-from-openai-text-embedding-3-large/](https://voxell.ai/compare/migrate-from-openai-text-embedding-3-large/)
- **Vertex AI Search vs Forge Sovereign VPC:** [https://voxell.ai/compare/vertex-ai-search-vs-forge-vpc/](https://voxell.ai/compare/vertex-ai-search-vs-forge-vpc/)

## License

MIT (c) Voxell, Inc.
