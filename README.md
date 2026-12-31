# AutoChemSDS MCP Server

[![npm version](https://img.shields.io/npm/v/autochemsds-mcp.svg)](https://www.npmjs.com/package/autochemsds-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-brightgreen.svg)](https://nodejs.org)
[![MCP Compatible](https://img.shields.io/badge/MCP-Model%20Context%20Protocol-purple.svg)](https://modelcontextprotocol.io)
[![Glama MCP Server](https://glama.ai/mcp/servers/@Huyiton/autochemsds-mcp/badge)](https://glama.ai/mcp/servers/@Huyiton/autochemsds-mcp)
[![Powered by AutoChemSDS](https://img.shields.io/badge/Data-AutoChemSDS.com-1a73e8.svg)](https://autochemsds.com/en/)

> **Model Context Protocol (MCP) server for [AutoChemSDS](https://autochemsds.com/en/)** — giving AI assistants direct, zero-auth access to free global chemical **Safety Data Sheets (SDS / MSDS)** under **UN GHS Rev. 11** & **China GB/T 16483 / GB 30000**, plus one-click **China 11-catalog regulatory compliance screening**.

[中文文档 (README_zh.md)](./README_zh.md) · [Online SDS Search](https://autochemsds.com/en/) · [Open API Guide](https://autochemsds.com/api-docs_en.html) · [China Regulatory Catalogs](https://autochemsds.com/catalog/hazardous-chemicals) · [GB 18218 Calculator](https://autochemsds.com/tools/gb18218)

---

## Why AutoChemSDS MCP?

- **Zero API Key / Zero Sign-Up**: Works out of the box with no credentials or paid subscription.
- **Dual Regulatory Standards**: Retrieve complete 16-section SDS data in English (**UN GHS Rev. 11**) or Chinese (**China GB/T 16483 & GB 30000**).
- **One-Click China Regulatory Compliance**: Screen any chemical across all **10 official Chinese regulatory catalogs + GB 18218-2018 Table 1** in a single tool call:
  1. Catalogue of Hazardous Chemicals (2026 Edition, incl. 2022 Diesel revision & 2026 additions + Highly Toxic markers)
  2. Catalogue of Explosive Precursor Hazardous Chemicals (2017)
  3. Classification and Varieties of Precursor Chemicals (2025-12-31)
  4. Key Supervised Hazardous Chemicals (Batch 1 & 2)
  5. Catalogue of Highly Toxic Substances
  6. Controlled Chemicals List (MIIT Decree No. 52 — Schedules 1–3 with official exemptions)
  7. Occupational Exposure Limits for Hazardous Agents in the Workplace (**GBZ 2.1—2019** incl. Amendments 1 & 2 — 411 OELs & 29 BELs)
  8. Narcotic Drugs and Psychotropic Substances Lists (2025 Edition — 524 items)
  9. List of Toxic Chemicals Severely Restricted in China (2023 Edition — 9 categories)
  10. Priority Control Chemical List (Batch 1–3 — PC001–PC063, 63 items)
  11. **GB 18218-2018** Major Hazard Identification Table 1 (85 items) Threshold Quantities (`Q` & `β`)
- **Built-in Smart Caching**: Automatically caches responses in memory (30-minute TTL, up to 200 entries) so repeated lookups during an AI conversation consume **0 extra daily quota**.
- **Low-Token Design**: Compact Markdown endpoints + optional SDS section filtering (`sections: [2, 8, 9, 14]`) keep LLM context lean and accurate.

---

## Quick Start

### Claude Desktop / Cursor / Windsurf / Cline / Antigravity

Add `autochemsds` to your MCP client's configuration file (e.g. `claude_desktop_config.json`, `.cursor/mcp.json`, or Antigravity MCP settings):

```json
{
  "mcpServers": {
    "autochemsds": {
      "command": "npx",
      "args": ["-y", "autochemsds-mcp"]
    }
  }
}
```

### Run from Source (GitHub Clone)

```bash
git clone https://github.com/Huyiton/autochemsds-mcp.git
cd autochemsds-mcp
npm install
npm run build
```

Then configure your MCP client to point to `dist/index.js`:

```json
{
  "mcpServers": {
    "autochemsds": {
      "command": "node",
      "args": ["/absolute/path/to/autochemsds-mcp/dist/index.js"]
    }
  }
}
```

---

## Available MCP Tools

| Tool | Parameters | Description |
| :--- | :--- | :--- |
| `get_sds_markdown` | `identifier`, `lang` (`"en"` \| `"zh"`) | Retrieve a complete 16-section SDS in compact Markdown with links to the free web page & Word (`.docx`) download on [AutoChemSDS](https://autochemsds.com/en/). |
| `get_sds_structured` | `identifier`, `lang`, `sections?` (`number[]`) | Retrieve field-by-field structured JSON for all 16 SDS sections. Pass `sections: [2, 8, 9, 14]` to fetch only specific sections for template filling. |
| `check_china_regulations` | `identifier` | Screen a single chemical across all 10 official Chinese regulatory catalogs plus GB 18218-2018 Table 1 in one call. |
| `get_ghs_and_transport_summary` | `identifier`, `lang` | Extract GHS hazard classes, signal word, pictograms, H/P codes, UN number, hazard class, packing group, flash/boiling/melting points, and OELs (reuses cache). |
| `resolve_cas_number` | `query` | Resolve an English or Chinese chemical name (or synonym) to its standard CAS Registry Number. |

### MCP Prompts & Resources

- **Prompt `fill_company_sds_template`**: Instructs the AI to map structured AutoChemSDS JSON onto your company's Word/Excel SDS template without hallucinating values.
- **Prompt `china_chemical_compliance_audit`**: Runs a combined 11-catalog Chinese compliance check and GHS/UN transport safety briefing.
- **Resource Template `autochemsds://sds/{lang}/{identifier}`**: Direct read-only Markdown SDS resource (e.g. `autochemsds://sds/en/64-17-5`).

---

## Example Prompts

- *"Check all Chinese regulatory lists for Benzene (71-43-2) and give me its GBZ 2.1 exposure limits and GB 18218 threshold quantity."*
- *"Get the UN GHS Rev. 11 GHS classification, H/P codes, flash point, and UN transport number for Acetone (67-64-1)."*
- *"I attached our company's Word SDS template. Fetch structured Chinese SDS data for Ethanol (64-17-5) and map each field to our template."*
- *"Is Chloroform (67-66-3) regulated as a drug precursor or priority control chemical in China?"*

---

## Environment Variables (Optional)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `AUTOCHEMSDS_BASE_URL` | `https://autochemsds.com` | Override API base URL (useful for local development/testing) |
| `AUTOCHEMSDS_CACHE_TTL_MS` | `1800000` (30 min) | In-memory cache duration in milliseconds |
| `AUTOCHEMSDS_TIMEOUT_MS` | `30000` (30 s) | HTTP request timeout in milliseconds |

---

## Rate Limits & Fair Use

AutoChemSDS provides free public API access (**35 requests per IP per day**, resetting at midnight UTC+8) for single-chemical lookups. This MCP server caches responses in memory to minimize repeated API calls. Automated bulk scraping or database dumping is prohibited.

---

## Useful Links on AutoChemSDS

- [AutoChemSDS English Homepage](https://autochemsds.com/en/) — Free SDS/MSDS Search & Word Download
- [AutoChemSDS 中文首页](https://autochemsds.com/) — 免登录免费中英文 SDS 查询与 Word 下载
- [China Regulatory Catalogs One-Click Screening](https://autochemsds.com/catalog/hazardous-chemicals) — 10 Official Chinese Lists
- [GB 18218-2018 Major Hazard R-Value Calculator](https://autochemsds.com/tools/gb18218) — Online Threshold & R-Value Tool
- [GBZ 2.1—2019 Occupational Exposure Limits](https://autochemsds.com/catalog/gbz2-1) — 411 OELs + 29 BELs
- [UN Number & Dangerous Goods Transport Lookup](https://autochemsds.com/en/un) — 2,337 UN Entries
- [GHS H/P Statement Classification Tree](https://autochemsds.com/en/ghs/codes) — UN GHS Rev. 11 & China GB 30000
- [Open API Documentation](https://autochemsds.com/api-docs_en.html) & [`llms.txt`](https://autochemsds.com/llms.txt)

## Disclaimer

Chemical safety and regulatory information is provided for reference only. Always have a qualified EHS / chemical compliance professional verify Safety Data Sheets and regulatory determinations before operational or commercial use.

## License

MIT © [AutoChemSDS](https://autochemsds.com)
