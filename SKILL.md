---
name: voxell-forge-mcp
description: Query primary-source filings and technical corpora (SEC EDGAR, USPTO patents, NASA NTRS, arXiv, NIST/HIPAA/EU AI Act/SOC 2 compliance), query shared counterparty Spaces, audit documents for cross-document contradictions, and live-unlock workspace dashboard tools via 1-click browser approve with Voxell Forge (@voxell/forge-mcp v0.4.0). Works immediately with zero API key.
license: MIT
---

# Voxell Forge MCP (`@voxell/forge-mcp` v0.4.0)

`@voxell/forge-mcp` (`ai.voxell/forge` in the Official MCP Registry) connects coding, security, and diligence agents to [Voxell Forge](https://voxell.ai/mcp/) over Streamable HTTP (`https://api.voxell.ai/mcp` and `https://voxell.ai/s/{slug}/mcp`) or local stdio (`npx -y @voxell/forge-mcp`).

## 1-Command Setup (Zero API Key)

```bash
# Domain-pinned primary corpora
claude mcp add --transport http sec-edgar https://voxell.ai/s/sec_edgar_filings/mcp
claude mcp add --transport http uspto https://voxell.ai/s/uspto_patents/mcp
claude mcp add --transport http nasa https://voxell.ai/s/nasa_technical_reports/mcp
claude mcp add --transport http vciy https://app.vciy.com/api/v1/mcp

# Unified multi-corpus resolver + contradiction X-Ray
claude mcp add --transport http forge https://api.voxell.ai/mcp
codex mcp add forge --url https://api.voxell.ai/mcp
```

For private workspace corpora (`FORGE_API_KEY` from `https://dash.voxell.ai/keys`):

```bash
claude mcp add --transport http forge https://api.voxell.ai/mcp \
  --header "Authorization: Bearer $FORGE_API_KEY"
codex mcp add forge --url https://api.voxell.ai/mcp --bearer-token-env-var FORGE_API_KEY
```

## Starter Tools & Live Dashboard Unlock

1. `resolve_library_id`: Resolve primary-source (`sec_edgar_filings`, `uspto_patents`, `nasa_technical_reports`, `industry_technical_papers`) and compliance (`nist-ai-rmf`, `hipaa-security-rule`, `eu-ai-act`, `soc2-trust-criteria`, `owasp-llm-top-10`) Space slugs.
2. `query_verified_docs`: Cited retrieval and grounded answer generation over any Space returned by `resolve_library_id`.
3. `search_verified_docs`: Ranked verbatim source passages and citations from a public `space` or private workspace `corpus`.
4. `ask_cited_answer`: Grounded answer strictly from verified passages with numbered inline citations.
5. `forge_xray_audit`: Keyless `POST /api/v1/agent/xray` contradiction and RAG-readiness audit over 1 to 10 inline documents or public `https://` URLs.
6. `unlock_dashboard`: Initiates a 1-click browser approve on `dash.voxell.ai` and emits `notifications/tools/list_changed` to unlock all 10 Voxell Forge customer dashboard tools in-session with zero config edits or restart.
