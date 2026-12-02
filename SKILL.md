---
name: voxell-forge-mcp
description: Resolve public framework and compliance documentation, audit documents for factual contradictions and Aggarwal GEO citation readiness, run retrieval bake-offs, search verified passages, generate cited answers, and produce Turbo/Pro embeddings with Voxell Forge (@voxell/forge-mcp v0.2.1). Works immediately with zero API key.
license: MIT
---

# Voxell Forge MCP (`@voxell/forge-mcp` v0.2.1)

`@voxell/forge-mcp` connects coding agents to [Voxell Forge](https://voxell.ai/forge/) over stdio (`npx -y @voxell/forge-mcp`) or zero-install Streamable HTTP (`https://api.voxell.ai/mcp/try` and `https://api.voxell.ai/mcp`).

## Setup

Zero API key required for contradiction audits, retrieval bake-offs, and public Spaces:

```json
{
  "mcpServers": {
    "forge": {
      "command": "npx",
      "args": ["-y", "@voxell/forge-mcp"]
    }
  }
}
```

Set `FORGE_API_KEY` (free forever on `turbo` at [https://dash.voxell.ai/keys](https://dash.voxell.ai/keys)) to query private corpora and call `embed`.

## Tools

1. `forge_xray_audit`: Keyless `POST /api/v1/agent/xray` audit for cross-document contradictions and Aggarwal GEO citation readiness (up to 10 inline documents or public HTTPS URLs).
2. `forge_bakeoff_compare`: Keyless `POST /api/v1/agent/bakeoff` comparison between vanilla cosine retrieval and Voxell Forge conditioned (`C_corpus`) + Play 1 AMQ + `0.8849` neural reranking.
3. `search_verified_docs`: Search verified passages in a private `corpus` or keyless public `space` (defaults to `nasa_technical_reports`).
4. `ask_cited_answer`: Generate grounded answers with inline citations from verified passages in a private `corpus` or keyless public `space`.
5. `embed`: Generate L2-normalized vectors using `turbo` (`1024d`, `$0` forever, default) or `pro` (`2560d` Matryoshka `256..2560`, `$0.25/1M` tokens). Use `input_type: "query"` for search queries and `input_type: "document"` for indexed passages.
6. `list_models_and_spaces`: Inspect `turbo`, `pro`, `max` reranking (`0.8849 nDCG@10`, `75.93% Strict@1`), and keyless public Spaces (`voxell_forge_docs`, `nasa_technical_reports`, `sec_edgar`, `uspto_patents`, `arxiv_papers`).
7. `resolve_library_id`: Fuzzy-match any library, framework, cloud, or compliance standard name against all indexed public Voxell Forge Atlas Spaces.
8. `query_verified_docs`: Run cited retrieval and grounded answers (`CP-5A` `Pro 2560d` + `0.8849` `Max` rerank + Coherence conflict check) over a resolved `library_id`.
