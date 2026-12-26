#!/usr/bin/env node
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { AutoChemSdsClient, AutoChemSdsError, PKG_VERSION, type SdsLang } from "./client.js";
import {
  buildFooter,
  filterSdsSections,
  formatComplianceMarkdown,
  formatGhsAndTransportSummary,
} from "./formatters.js";

const client = new AutoChemSdsClient();

const server = new McpServer({
  name: "autochemsds-mcp",
  version: PKG_VERSION,
});

function errorResult(err: unknown) {
  const msg = err instanceof AutoChemSdsError ? err.message : `Unexpected error: ${err instanceof Error ? err.message : String(err)}`;
  return {
    isError: true,
    content: [{ type: "text" as const, text: msg }],
  };
}

// 1. Compact Markdown SDS
server.registerTool(
  "get_sds_markdown",
  {
    title: "Get Chemical SDS (Compact Markdown)",
    description:
      "Retrieve a complete, LLM-friendly 16-section Safety Data Sheet (SDS/MSDS) in compact Markdown from AutoChemSDS. Supports UN GHS Rev. 11 (lang='en') and China GB/T 16483 & GB 30000 (lang='zh'). Accepts a CAS number (e.g. '64-17-5') or chemical name.",
    inputSchema: {
      identifier: z.string().min(1).describe("CAS number (e.g. '67-64-1') or chemical name in English/Chinese (e.g. 'acetone', '乙醇')"),
      lang: z.enum(["en", "zh"]).default("en").describe("'en' for UN GHS Rev. 11 English SDS, 'zh' for China GB/T 16483 & GB 30000 Chinese SDS"),
    },
  },
  async ({ identifier, lang }) => {
    try {
      const res = await client.getSdsMarkdown(identifier, lang as SdsLang);
      const casMatch = res.data.match(/\b\d{2,7}-\d{2}-\d\b/);
      const cas = /^\d{2,7}-\d{2}-\d$/.test(identifier.trim()) ? identifier.trim() : casMatch?.[0];
      return {
        content: [{ type: "text", text: `${res.data}${buildFooter(cas, res.remainingQuota, res.cached)}` }],
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

// 2. Structured JSON SDS with optional section filter
server.registerTool(
  "get_sds_structured",
  {
    title: "Get Structured Chemical SDS (JSON)",
    description:
      "Retrieve field-by-field structured JSON for all 16 SDS sections — ideal for filling company Word/Excel SDS templates or extracting exact physical/toxicological values. Optionally pass section numbers (1–16) to reduce token usage.",
    inputSchema: {
      identifier: z.string().min(1).describe("CAS number (e.g. '67-64-1') or chemical name"),
      lang: z.enum(["en", "zh"]).default("en").describe("'en' (UN GHS Rev. 11) or 'zh' (China GB 30000)"),
      sections: z
        .array(z.number().int().min(1).max(16))
        .optional()
        .describe("Optional list of SDS section numbers (1-16) to return, e.g. [2, 8, 9, 14]. Omit for all 16 sections."),
    },
  },
  async ({ identifier, lang, sections }) => {
    try {
      const res = await client.getSdsStructured(identifier, lang as SdsLang);
      const filtered = filterSdsSections(res.data, sections);
      const output = {
        ...filtered,
        _meta: {
          cached: res.cached,
          remaining_daily_quota: res.remainingQuota,
          source: "https://autochemsds.com",
        },
      };
      return {
        content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

// 3. One-click China 10+1 Regulatory Catalog Compliance Screening
server.registerTool(
  "check_china_regulations",
  {
    title: "Check China Chemical Regulatory Catalogs (All 11 Lists)",
    description:
      "Screen a single chemical in one call against all 10 official Chinese regulatory catalogs (Hazardous Chemicals 2026, Explosive Precursors 2017, Drug Precursors 2025, Key Supervised, High-Toxic, Controlled Chemicals Decree 52, GBZ 2.1-2019 OELs/BELs, Narcotics & Psychotropics 2025, Severely Restricted Toxic 2023, Priority Control) plus GB 18218-2018 Table 1 major hazard threshold quantities.",
    inputSchema: {
      identifier: z.string().min(1).describe("CAS number (e.g. '71-43-2', '67-66-3') or chemical name in Chinese/English (e.g. '苯', 'Chloroform')"),
    },
  },
  async ({ identifier }) => {
    try {
      const res = await client.checkChinaRegulations(identifier);
      const markdown = formatComplianceMarkdown(res.data, res.remainingQuota, res.cached);
      return {
        content: [{ type: "text", text: markdown }],
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

// 4. Quick GHS + UN Transport + OEL + Physical Properties Summary
server.registerTool(
  "get_ghs_and_transport_summary",
  {
    title: "Get GHS Classification & UN Transport Summary",
    description:
      "Extract a concise EHS safety card containing GHS classifications, signal word, pictograms, H/P statements, UN transport number, hazard class, packing group, flash/boiling/melting points, and occupational exposure limits. Reuses cached SDS data without extra API quota.",
    inputSchema: {
      identifier: z.string().min(1).describe("CAS number (e.g. '64-17-5') or chemical name"),
      lang: z.enum(["en", "zh"]).default("en").describe("'en' (UN GHS Rev. 11) or 'zh' (China GB 30000)"),
    },
  },
  async ({ identifier, lang }) => {
    try {
      const res = await client.getSdsStructured(identifier, lang as SdsLang);
      const summary = formatGhsAndTransportSummary(res.data, lang as SdsLang, res.remainingQuota, res.cached);
      return {
        content: [{ type: "text", text: summary }],
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

// 5. Resolve Chemical Name to CAS Number
server.registerTool(
  "resolve_cas_number",
  {
    title: "Resolve Chemical Name to CAS Number",
    description: "Resolve a Chinese or English chemical name (or synonym) to its standard CAS Registry Number via AutoChemSDS.",
    inputSchema: {
      query: z.string().min(1).describe("Chemical name in Chinese or English (e.g. '乙醇', 'Ethanol', 'Acetone')"),
    },
  },
  async ({ query }) => {
    try {
      const res = await client.resolveCas(query);
      const cas = res.data.cas;
      const text = [
        `- **Query**: ${query}`,
        `- **CAS Number**: \`${cas}\``,
        `- **English SDS (UN GHS Rev. 11)**: https://autochemsds.com/sds/en/${cas}`,
        `- **Chinese SDS (GB/T 16483)**: https://autochemsds.com/sds/${cas}`,
        buildFooter(cas, res.remainingQuota, res.cached),
      ].join("\n");
      return {
        content: [{ type: "text", text }],
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

// Resource Template: autochemsds://sds/{lang}/{identifier}
server.registerResource(
  "chemical-sds",
  new ResourceTemplate("autochemsds://sds/{lang}/{identifier}", { list: undefined }),
  {
    title: "Chemical Safety Data Sheet (SDS)",
    description: "Read a chemical Safety Data Sheet in Markdown directly as an MCP resource. lang must be 'en' or 'zh'.",
    mimeType: "text/markdown",
  },
  async (uri, variables) => {
    const langRaw = String(variables.lang ?? "en").toLowerCase();
    const lang: SdsLang = langRaw === "zh" ? "zh" : "en";
    const identifier = decodeURIComponent(String(variables.identifier ?? ""));
    const res = await client.getSdsMarkdown(identifier, lang);
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: res.data,
        },
      ],
    };
  },
);

// Prompts for EHS workflows
server.registerPrompt(
  "fill_company_sds_template",
  {
    title: "Fill Company SDS Template",
    description: "Guide the AI to fetch structured AutoChemSDS data and accurately populate a user-supplied company SDS template without fabricating values.",
    argsSchema: {
      identifier: z.string().describe("CAS number or chemical name (e.g. '67-64-1' or 'Acetone')"),
      lang: z.enum(["en", "zh"]).optional().describe("Target SDS language ('en' or 'zh')"),
    },
  },
  ({ identifier, lang }) => {
    const targetLang = lang ?? "en";
    const text =
      targetLang === "zh"
        ? `请调用 \`get_sds_structured\` 工具（identifier="${identifier}", lang="zh"）获取符合 GB/T 16483 与 GB 30000 标准的 16 部分结构化数据，并按以下规则填写我提供的公司 SDS 模板：\n1. 仅使用工具返回的权威数据，严禁编造、推测或修改数值、单位、GHS 分类、H/P 语句与 UN 编号。\n2. 接口返回"无资料"的项目保持"无资料"。\n3. 先输出"模板字段 → JSON 键值"对照表供我确认，再按原格式填充，企业名称/地址/应急电话用【待填写】占位。`
        : `Call the \`get_sds_structured\` tool (identifier="${identifier}", lang="en") to obtain structured UN GHS Rev. 11 data for all 16 SDS sections, then fill my company SDS template following these rules:\n1. Use ONLY data returned by AutoChemSDS — never invent, guess, or alter values, units, GHS classifications, H/P statements, or UN numbers.\n2. Keep "No data available" verbatim where reported.\n3. Show a "Template Field -> JSON Key" mapping table first, then populate the template while keeping supplier details as [TO BE FILLED].`;
    return {
      messages: [{ role: "user", content: { type: "text", text } }],
    };
  },
);

server.registerPrompt(
  "china_chemical_compliance_audit",
  {
    title: "China Chemical Regulatory Compliance Audit",
    description: "Run a complete EHS regulatory screening for a chemical in China (all 10 catalogs + GB 18218) combined with its GHS and UN transport hazard summary.",
    argsSchema: {
      identifier: z.string().describe("CAS number or chemical name (e.g. '71-43-2' or '苯')"),
    },
  },
  ({ identifier }) => ({
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: `Please perform a comprehensive China chemical regulatory compliance audit for "${identifier}":\n1. Call \`check_china_regulations\` to check all 10 official Chinese regulatory catalogs plus GB 18218-2018 Table 1.\n2. Call \`get_ghs_and_transport_summary\` (lang="zh") to inspect its GB 30000 GHS hazards, UN transport class, flash point, and GBZ 2.1 exposure limits.\n3. Produce a clear executive summary table highlighting mandatory permits/controls (e.g., hazardous chemical registration, explosive/drug precursor filing, controlled chemicals, major hazard assessment, OEL monitoring) and cite the AutoChemSDS links.`,
        },
      },
    ],
  }),
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`AutoChemSDS MCP Server v${PKG_VERSION} running on stdio (API: ${client.baseUrl})`);
}

main().catch((err) => {
  console.error("Fatal error starting AutoChemSDS MCP Server:", err);
  process.exit(1);
});
