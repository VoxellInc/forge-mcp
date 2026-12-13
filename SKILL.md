---
name: voxell-forge-mcp
description: Resolve public framework and compliance documentation, audit documents for factual contradictions and Aggarwal GEO citation readiness, run retrieval bake-offs, search verified passages, generate cited answers, self-provision autonomous agent plans via ZeroClick, and produce Turbo/Preon/Pro embeddings with Voxell Forge (@voxell/forge-mcp v0.2.1). Works immediately with zero API key.
license: MIT
---

# Voxell Forge MCP (`@voxell/forge-mcp` v0.2.1)

`@voxell/forge-mcp` (`ai.voxell/forge` in the official MCP Registry) connects AI coding assistants and autonomous agents to [Voxell Forge](https://voxell.ai/forge/) over zero-install Streamable HTTP (`https://api.voxell.ai/mcp/try` and `https://api.voxell.ai/mcp`) or local stdio (`npx -y @voxell/forge-mcp`).

## 1-Click & CLI Setup (Zero API Key Required)

```bash
# OpenAI Codex CLI (keyless Streamable HTTP)
codex mcp add voxell-forge --url https://api.voxell.ai/mcp/try

# OpenAI Codex CLI (authenticated private corpora & embeddings)
codex mcp add voxell-forge --url https://api.voxell.ai/mcp --bearer-token-env-var FORGE_API_KEY

# Claude Code (keyless Streamable HTTP)
claude mcp add --transport http voxell-forge https://api.voxell.ai/mcp/try

# Claude Code (authenticated private corpora & embeddings)
claude mcp add --transport http voxell-forge https://api.voxell.ai/mcp \
  --header "Authorization: Bearer $FORGE_API_KEY"
```

Cursor, Google Antigravity (`mcp_config.json`), Windsurf, and VS Code (`mcp.json`):

```json
{
  "mcpServers": {
    "voxell-forge": {
      "url": "https://api.voxell.ai/mcp/try"
    }
  }
}
```

Stdio fallback (`npx -y @voxell/forge-mcp`):

```json
{
  "mcpServers": {
    "voxell-forge": {
      "command": "npx",
      "args": ["-y", "@voxell/forge-mcp"]
    }
  }
}
```

## Autonomous Agent Purchasing (ZeroClick Storefront)

Autonomous agents can discover plans, provision a Free (`$0`, `50` cited answers/mo, `250 MB` ephemeral) or Builder (`$19/mo` annual / `$24/mo` monthly, `1,500` cited answers/mo, `Preon 384d` + Neural Rerank, `5 GB`) key, or generate a hosted human handoff link without human OAuth:

- **Agent Instructions (`llms.txt`):** `https://agents.voxell.ai/llms.txt`
- **Catalog & Pricing Manifest:** `https://agents.voxell.ai/manifest.json`
- **Well-Known Agent Commerce Discovery:** `https://voxell.ai/.well-known/agent-commerce.json`
- **Authentication Headers:** Pass `Authorization: Bearer <fk_key>` on standard API and MCP requests. When settling a `402` Stripe Shared Payment Token (`spt_`) or `x402`/`MPP` challenge in `Authorization`, pass the agent access key in `ZC-Agent-Authorization: Bearer <fk_key>`.

## 8 MCP Tools

1. `resolve_library_id`: Fuzzy-match framework, cloud, or compliance names (`nextjs`, `cloudflare workers`, `stripe`, `google adk`, `soc2`, `hipaa`, `eu ai act`, `mcp`) against [Voxell Atlas](https://voxell.ai/atlas/) public Spaces.
2. `query_verified_docs`: Run cited retrieval and grounded answers (`Pro 2560d` + `0.8849` `Max` rerank + Coherence conflict gate) over any Space returned by `resolve_library_id`, or connect directly to `https://api.voxell.ai/s/{slug}/mcp`.
3. `forge_xray_audit`: Keyless `POST /api/v1/agent/xray` audit for cross-document contradictions and Aggarwal GEO citation readiness (up to 10 inline documents or public HTTPS URLs; public leaderboard at [https://voxell.ai/audit/](https://voxell.ai/audit/)).
4. `forge_bakeoff_compare`: Keyless `POST /api/v1/agent/bakeoff` comparison between vanilla unconditioned cosine retrieval and Voxell Forge conditioned (`C_corpus`) + `0.8849` `Max` neural reranking + Context Firewall span pruning.
5. `search_verified_docs`: Search verified passages in a private `corpus` or keyless public `space` (defaults to `nasa_technical_reports`).
6. `ask_cited_answer`: Generate grounded answers with inline citations from verified passages in a private `corpus` or keyless public `space`.
7. `embed`: Generate L2-normalized vectors using `turbo` (`1024d`, `$0` sandbox, default), `preon` (`384d`, `$0.04/1M` tokens, Smart Dictionary default), or `pro` (`2560d` Matryoshka `256..2560`, `$0.12/1M` tokens). Set `input_type: "query"` for queries and `input_type: "document"` for indexed passages.
8. `list_models_and_spaces`: Inspect `turbo`, `preon`, `pro`, `max` reranking (`0.8849 nDCG@10`, `75.93% Strict@1`), Coherence conflict holds, and keyless public Spaces.

## Companion Vulnerability & VEX MCP (`ai.voxell/vciy`)

For deterministic multi-authority CVE triage, scanner crushing, upstream fix-commit patch audits, and immutable Vulnerability Decision Records, pair `@voxell/forge-mcp` with [Vesper Sovereign AI](https://vciy.com/vesper) (`codex mcp add vciy --url https://app.vciy.com/api/v1/mcp`, agent storefront `https://agents.vciy.com/manifest.json`).
