import type { SdsLang } from "./client.js";

const PUBLIC_SITE = "https://autochemsds.com";

const SECTION_KEY_MAP: Record<number, string> = {
  1: "section_1_identification",
  2: "section_2_hazard_identification",
  3: "section_3_composition",
  4: "section_4_first_aid_measures",
  5: "section_5_fire_fighting_measures",
  6: "section_6_accidental_release_measures",
  7: "section_7_handling_and_storage",
  8: "section_8_exposure_controls",
  9: "section_9_physical_and_chemical_properties",
  10: "section_10_stability_and_reactivity",
  11: "section_11_toxicological_information",
  12: "section_12_ecological_information",
  13: "section_13_disposal_considerations",
  14: "section_14_transport_information",
  15: "section_15_regulatory_information",
  16: "section_16_other_information",
};

function str(v: unknown): string {
  if (v == null) return "";
  if (Array.isArray(v)) {
    return v
      .map((x) => (typeof x === "object" && x !== null ? JSON.stringify(x) : String(x)))
      .filter(Boolean)
      .join("; ");
  }
  if (typeof v === "object") return JSON.stringify(v);
  return String(v).trim();
}

export function buildFooter(cas: string | undefined, remainingQuota: string | null, cached: boolean): string {
  const lines = ["", "---"];
  if (cas) {
    lines.push(`- **Free Interactive SDS & Word (.docx) Download**: [English (UN GHS Rev. 11)](${PUBLIC_SITE}/sds/en/${cas}) | [中文 (GB/T 16483 & GB 30000)](${PUBLIC_SITE}/sds/${cas})`);
  }
  lines.push(`- **China Regulatory Screening & GB 18218 Calculator**: [Regulatory Catalogs](${PUBLIC_SITE}/catalog/hazardous-chemicals) | [GB 18218 Tool](${PUBLIC_SITE}/tools/gb18218)`);
  const quotaNote = cached
    ? "Served from local MCP cache (0 daily API quota used)"
    : remainingQuota
      ? `Remaining daily API quota for your IP: ${remainingQuota}/35`
      : "Powered by AutoChemSDS Open API (free, no API key required)";
  lines.push(`- **Source**: [AutoChemSDS](${PUBLIC_SITE}) · ${quotaNote}`);
  return lines.join("\n");
}

export function filterSdsSections(
  data: Record<string, unknown>,
  sectionNumbers?: number[],
): Record<string, unknown> {
  if (!sectionNumbers || sectionNumbers.length === 0) return data;
  const rawSections = (data.sections ?? {}) as Record<string, unknown>;
  const filtered: Record<string, unknown> = {};
  for (const num of sectionNumbers) {
    const key = SECTION_KEY_MAP[num];
    if (key && key in rawSections) {
      filtered[key] = rawSections[key];
    }
  }
  return {
    ...data,
    sections: filtered,
  };
}

export function formatComplianceMarkdown(
  data: Record<string, unknown>,
  remainingQuota: string | null,
  cached: boolean,
): string {
  const cn = str(data.chinese_name);
  const en = str(data.english_name);
  const cas = str(data.cas);
  const listed = Number(data.listed_count ?? 0);
  const total = Number(data.total_catalogs ?? 11);
  const riskTags = Array.isArray(data.risk_tags) ? data.risk_tags.map(String) : [];
  const catalogs = Array.isArray(data.catalogs) ? (data.catalogs as Array<Record<string, unknown>>) : [];

  const title = en ? `${cn} (${en})` : cn || cas;
  const lines: string[] = [
    `# China Chemical Regulatory Compliance Report: ${title}`,
    "",
    `- **CAS Number**: \`${cas || "N/A (Generic/Mixture entry)"}\``,
    `- **Screening Result**: Listed in **${listed} / ${total}** official Chinese regulatory catalogs`,
    `- **Risk Tags**: ${riskTags.length > 0 ? riskTags.map((t) => `\`${t}\``).join(" ") : "None of the 11 major catalogs matched"}`,
    "",
  ];

  const hits = catalogs.filter((c) => c.listed === true);
  const misses = catalogs.filter((c) => c.listed !== true);

  if (hits.length > 0) {
    lines.push("## Listed Regulatory Catalogs");
    for (const c of hits) {
      lines.push(`### ${str(c.catalog_name)}`);
      lines.push(`- **Status**: ${str(c.summary)}`);
      const details = Array.isArray(c.details) ? c.details.map(String) : [];
      for (const d of details) {
        lines.push(`  - ${d}`);
      }
      lines.push(`- **Reference**: ${PUBLIC_SITE}${str(c.url)}`);
      lines.push("");
    }
  } else {
    lines.push("## Listed Regulatory Catalogs");
    lines.push("Not listed in any of the 10 official Chinese chemical regulatory catalogs or GB 18218-2018 Table 1.");
    lines.push("");
  }

  if (misses.length > 0) {
    lines.push("## Not Listed");
    for (const c of misses) {
      const note = str(c.summary);
      const extra = note && note !== "未列入" ? ` — ${note}` : "";
      lines.push(`- ${str(c.catalog_name)}${extra}`);
    }
  }

  lines.push(buildFooter(cas || undefined, remainingQuota, cached));
  return lines.join("\n");
}

export function formatGhsAndTransportSummary(
  data: Record<string, unknown>,
  lang: SdsLang,
  remainingQuota: string | null,
  cached: boolean,
): string {
  const cas = str(data.cas_number);
  const sections = (data.sections ?? {}) as Record<string, Record<string, unknown>>;
  const s1 = sections.section_1_identification ?? {};
  const s2 = sections.section_2_hazard_identification ?? {};
  const s8 = sections.section_8_exposure_controls ?? {};
  const s9 = sections.section_9_physical_and_chemical_properties ?? {};
  const s14 = sections.section_14_transport_information ?? {};

  const name =
    lang === "zh"
      ? str(data.chinese_name || s1.chemical_name_cn || cas)
      : str(data.product_name || s1.product_identifier || data.english_name || cas);

  const oels = Array.isArray(s8.occupational_exposure_limits)
    ? (s8.occupational_exposure_limits as Array<Record<string, unknown>>)
        .slice(0, 6)
        .map((r) => `${str(r.standard)} ${str(r.type)}: ${str(r.value)}${r.note ? ` (${str(r.note)})` : ""}`)
    : [];

  const pictograms = Array.isArray(s2.pictograms)
    ? s2.pictograms.map((p) => `${str(p)} (${PUBLIC_SITE}/img/${str(p)})`)
    : [];

  const lines: string[] = [
    `# GHS & Transport Safety Summary: ${name}`,
    "",
    `- **CAS Number**: \`${cas || "N/A"}\``,
    `- **Formula / MW**: ${str(data.formula) || "N/A"} / ${str(data.molecular_weight) || "N/A"}`,
    `- **Standard**: ${lang === "zh" ? "China GB/T 16483 & GB 30000" : "UN GHS Rev. 11"}`,
    "",
    "## GHS Hazard Identification (Section 2)",
    `- **Signal Word**: ${str(s2.signal_word) || "N/A"}`,
    `- **GHS Classifications**: ${str(s2.ghs_classification) || "N/A"}`,
    `- **Pictograms**: ${pictograms.length > 0 ? pictograms.join(", ") : "None / N/A"}`,
    `- **Hazard Statements (H-codes)**: ${str(s2.hazard_statements) || "N/A"}`,
    `- **Precautionary Statements (P-codes)**: ${str(s2.precautionary_statements) || "N/A"}`,
    "",
    "## Transport Information (Section 14)",
    `- **UN Number**: ${str(s14.un_number) || "N/A"}`,
    `- **Proper Shipping Name**: ${str(s14.un_proper_shipping_name || s14.proper_shipping_name) || "N/A"}`,
    `- **Hazard Class**: ${str(s14.transport_hazard_class || s14.hazard_class) || "N/A"}`,
    `- **Packing Group**: ${str(s14.packing_group) || "N/A"}`,
    `- **Environmental / Marine Hazard**: ${str(s14.environmental_hazards || s14.marine_pollutant) || "N/A"}`,
    "",
    "## Key Physical Properties (Section 9)",
    `- **Appearance**: ${str(s9.appearance) || "N/A"}`,
    `- **Flash Point**: ${str(s9.flash_point) || "N/A"}`,
    `- **Boiling Point**: ${str(s9.boiling_point_or_range || s9.boiling_point) || "N/A"}`,
    `- **Melting Point**: ${str(s9.melting_point_freezing_point || s9.melting_point) || "N/A"}`,
    `- **Solubility**: ${str(s9.solubility) || "N/A"}`,
  ];

  if (oels.length > 0) {
    lines.push("", "## Occupational Exposure Limits (Section 8)");
    for (const row of oels) {
      lines.push(`- ${row}`);
    }
  }

  lines.push(buildFooter(cas || undefined, remainingQuota, cached));
  return lines.join("\n");
}
