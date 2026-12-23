# @voxell/forge-mcp

[![npm version](https://img.shields.io/npm/v/@voxell/forge-mcp)](https://www.npmjs.com/package/@voxell/forge-mcp)
[![MCP Registry](https://img.shields.io/badge/MCP_Registry-ai.voxell%2Fforge-0d6b4a)](https://registry.modelcontextprotocol.io)
[![VoxellInc/forge-mcp MCP server](https://glama.ai/mcp/servers/VoxellInc/forge-mcp/badges/score.svg)](https://glama.ai/mcp/servers/VoxellInc/forge-mcp)
[![OpenVEX Verified](https://app.vciy.com/badge/openvex.svg)](https://vciy.com/verify)
[![Live CISA KEV](https://app.vciy.com/badge/kev.svg)](https://vciy.com/kev)
[![AI Docs Truth](https://api.voxell.ai/badge/voxell.ai.svg)](https://voxell.ai/audit/)

Primary-source authority and workspace **Model Context Protocol (MCP)** server (`v0.4.0`, registry ID `ai.voxell/forge`) for **[Voxell Forge](https://voxell.ai/mcp/)**.

Built for tasks where default LLM memory and generic web search hallucinate: **SEC EDGAR filings** (`2,010` filings, `183,955` passages), **USPTO granted patents** (`4,008` patents, `378,252` passages), **NASA technical reports** (`1,210` reports, `378,725` passages), **arXiv technical papers** (`589` papers, `39,953` passages), **regulatory standards** (`NIST AI RMF`, `HIPAA Security Rule`, `EU AI Act`, `SOC 2`, `OWASP LLM Top 10`), **private counterparty Spaces** (`/s/{slug}/mcp`), and **cross-document contradiction X-Ray audits**.

Works immediately with **zero API key** over Remote Streamable HTTP (`https://api.voxell.ai/mcp`) or `npx -y @voxell/forge-mcp`.

### Try It Live in Your Browser (Zero Install, `<350 ms` Round-Trip)

- **[Interactive Streamable HTTP MCP Inspector](https://voxell.ai/mcp/#mcp-live-demo)** | **[Codex, Claude & Cursor Setup Guide](https://voxell.ai/mcp/codex-claude-cursor-setup/)** | **[Live GPU Demos](https://voxell.ai/demos/)**
- **1-Click Auto-Executing Live Proofs:** [SEC EDGAR 10-K Warrant Fair Value](https://voxell.ai/mcp/?space=sec_edgar_filings&q=NVIDIA+Level+3+equity+derivative+warrant+fair+value+gains#mcp-live-demo) | [USPTO Electromigration Equation](https://voxell.ai/mcp/?space=uspto_patents&q=Black%27s+equation+electromigration+mean+time+to+failure+current+density#mcp-live-demo) | [NASA Cryogenic Boil-Off Control](https://voxell.ai/mcp/?space=nasa_technical_reports&q=cryogenic+liquid+hydrogen+zero+boil-off+active+cooling#mcp-live-demo) | [arXiv Speculative Decoding](https://voxell.ai/mcp/?space=industry_technical_papers&q=speculative+decoding+acceptance+rate+draft+model+verification#mcp-live-demo)
- **Empirical Leaderboards & Receipts:** [2026-12-19 Primary-Source Retrieval Receipts (`87%` answer@1, `95%` answer@3, `98%` doc@10)](https://voxell.ai/retrieval/) | [13-Model Frontier Contradiction & MCP Leaderboard (`96.4` vs `69.6`)](https://voxell.ai/leaderboard/)

---

## 1-Command Domain-Pinned Authority MCPs (Zero API Key)

Mount only the primary corpus your coding, security, or diligence workflow needs:

```bash
# SEC EDGAR Filings (10-K, 10-Q, 8-K footnotes, covenants, segment disclosures)
claude mcp add --transport http sec-edgar https://voxell.ai/s/sec_edgar_filings/mcp
codex mcp add sec-edgar --url https://voxell.ai/s/sec_edgar_filings/mcp

# USPTO Granted Patents (full specifications + claims prior-art verification)
claude mcp add --transport http uspto https://voxell.ai/s/uspto_patents/mcp
codex mcp add uspto --url https://voxell.ai/s/uspto_patents/mcp

# NASA Technical Reports (aerospace, propulsion, materials, NDE reports)
claude mcp add --transport http nasa https://voxell.ai/s/nasa_technical_reports/mcp
codex mcp add nasa --url https://voxell.ai/s/nasa_technical_reports/mcp

# Companion Vulnerability & CISA KEV Receipt MCP (404,496 CVEs + OpenVEX)
claude mcp add --transport http vciy https://app.vciy.com/api/v1/mcp
codex mcp add vciy --url https://app.vciy.com/api/v1/mcp

# Unified Multi-Corpus Resolver + Contradiction X-Ray (keyless trial or Bearer key)
claude mcp add --transport http forge https://api.voxell.ai/mcp
codex mcp add forge --url https://api.voxell.ai/mcp
```

[![Add Remote HTTP MCP to Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](cursor://anysphere.cursor-deeplink/mcp/install?name=forge&config=eyJ1cmwiOiJodHRwczovL2FwaS52b3hlbGwuYWkvbWNwIn0=)
[![Install Remote HTTP in VS Code](https://img.shields.io/badge/VS_Code-Install_Remote_HTTP-0098FF?style=flat-square&logo=visualstudiocode&logoColor=white)](vscode:mcp/install?%7B%22name%22%3A%22forge%22%2C%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fapi.voxell.ai%2Fmcp%22%7D)

### Cursor, Windsurf, Google Antigravity & VS Code (`mcp.json`)

```json
{
  "mcpServers": {
    "forge": {
      "url": "https://api.voxell.ai/mcp"
    }
  }
}
```

### Private Workspace Corpora & Shared Counterparty Spaces

To query private workspace corpora, add `FORGE_API_KEY` from [dash.voxell.ai/keys](https://dash.voxell.ai/keys):

```bash
claude mcp add --transport http forge https://api.voxell.ai/mcp \
  --header "Authorization: Bearer $FORGE_API_KEY"
```

Every published [Voxell Space](https://voxell.ai/spaces/) (deal rooms, compliance packs, private SDK docs) also exposes its own dedicated MCP endpoint at `https://voxell.ai/s/{slug}/mcp` so counterparties can query shared documents directly from Claude Code, Cursor, or Codex.

### Local Stdio Fallback (`npx`)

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

---

## Starter Tools + 1-Click Live Dashboard Unlock

`@voxell/forge-mcp` starts keylessly with 5 primary-source retrieval and audit tools plus `unlock_dashboard` for 1-click browser OAuth approval on `dash.voxell.ai`:

| Tool | Auth | Purpose |
|------|------|---------|
| `resolve_library_id` | Keyless | Resolve primary-source corpora (`sec_edgar_filings`, `uspto_patents`, `nasa_technical_reports`, `industry_technical_papers`) and compliance Spaces (`nist-ai-rmf`, `hipaa-security-rule`, `eu-ai-act`, `soc2-trust-criteria`, `owasp-llm-top-10`). |
| `query_verified_docs` | Keyless | Cited retrieval and grounded synthesis over any Space returned by `resolve_library_id`, including Coherence cross-document conflict checks. |
| `search_verified_docs` | Keyless / Key | Return ranked verbatim source passages, document citations, and corpus quality scores from any public Space or private workspace `corpus`. |
| `ask_cited_answer` | Keyless / Key | Synthesize a grounded answer strictly from verified passages with numbered inline citations. |
| `forge_xray_audit` | Keyless | Audit 1 to 10 inline documents or public `https://` URLs for cross-document factual contradictions and RAG citation readiness. |
| `unlock_dashboard` | Keyless -> OAuth | Initiates a 1-click human browser approve on `dash.voxell.ai`, stores a 30-day revocable local grant (`0600`), and emits `notifications/tools/list_changed` to unlock all 10 Forge customer dashboard tools (`dashboard_menu`, `spaces_manage`, `corpora_manage`, `documents_manage`, `xray_and_quality`, `keys_manage`, `usage_and_ledger`, `billing_upgrade`, `team_manage`, `line_command`) with zero config edits or IDE restart. |

> **Programmatic Vector SDK Tools:** Raw vector generation (`embed` across `turbo` `1024d`, `preon` `384d`, and `pro` `2560d` Matryoshka, plus `list_models_and_spaces`) is disabled by default in stdio mode to avoid dumping float arrays into coding-agent context windows. Set `FORGE_MCP_ENABLE_EMBED=1` when an automated pipeline explicitly requires MCP vector generation, or call `POST https://api.voxell.ai/v1/embeddings` directly.

---

## Measured Retrieval Receipts

Across `7,817` real public documents and `980,885` passages (`800` certified questions across SEC filings, arXiv technical papers, NASA technical reports, and USPTO patents, measured `2026-12-19`), the first result answers the question **`87%`** of the time, one of the top three answers **`95%`** of the time, and the labelled document lands in the top ten **`98%`** of the time.

- **SEC filings (`2,010` docs, `183,955` passages):** `0.867` nDCG@10, `93.5%` answer@1, `97.0%` answer@3
- **USPTO patents (`4,008` docs, `378,252` passages):** `0.819` nDCG@10, `90.0%` answer@1, `97.0%` answer@3
- **arXiv technical papers (`589` docs, `39,953` passages):** `0.878` nDCG@10, `85.0%` answer@1, `94.0%` answer@3
- **NASA technical reports (`1,210` docs, `378,725` passages):** `0.822` nDCG@10, `78.4%` answer@1, `92.0%` answer@3

*Method caveat:* Questions and reference answers on the public receipts are model-written from the documents and model-judged, which is easier than a human-authored test set. They describe this system on these four corpora and are not a comparison with other vendors. Full sample questions including misses are published at [voxell.ai/retrieval/](https://voxell.ai/retrieval/).

Ingot-8B-R3, whose weights serve Forge's Ultra tier, scored 75.98 Mean (Task) across the 41 MTEB English v2 tasks ([model card](https://huggingface.co/JCorners/Ingot-8B-R3)). When MTEB published its results in June 2026, that was, to our knowledge, the #1 score among English embedding models developed in the US. The Ultra API reads up to 2,048 tokens per input, so API results can differ from the benchmark run.

---

## Terms and Warranty

Use of Voxell Forge through this package is governed by the [Voxell Terms of Service](https://voxell.ai/terms/) and [Privacy Policy](https://voxell.ai/privacy/). This package (`MIT` license), Voxell Forge, and its outputs are provided "as is", without warranty of any kind.
