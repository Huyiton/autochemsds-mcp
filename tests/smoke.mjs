import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const baseUrl = process.env.AUTOCHEMSDS_BASE_URL || "http://127.0.0.1:18001";

async function run() {
  const transport = new StdioClientTransport({
    command: "node",
    args: ["dist/index.js"],
    env: {
      ...process.env,
      AUTOCHEMSDS_BASE_URL: baseUrl,
    },
  });

  const client = new Client({
    name: "autochemsds-mcp-smoke-test",
    version: "1.0.0",
  });

  await client.connect(transport);

  try {
    const tools = await client.listTools();
    const names = tools.tools.map((t) => t.name).sort();
    console.log("Tools registered:", names);
    assert.deepEqual(names, [
      "check_china_regulations",
      "get_ghs_and_transport_summary",
      "get_sds_markdown",
      "get_sds_structured",
      "resolve_cas_number",
    ]);

    const prompts = await client.listPrompts();
    console.log("Prompts registered:", prompts.prompts.map((p) => p.name));
    assert.equal(prompts.prompts.length, 2);

    // 1. China 11-catalog compliance screening
    const compRes = await client.callTool({
      name: "check_china_regulations",
      arguments: { identifier: "71-43-2" },
    });
    const compText = compRes.content[0].text;
    assert.ok(!compRes.isError, "check_china_regulations should succeed");
    assert.ok(compText.includes("71-43-2"), "should contain CAS 71-43-2");
    assert.ok(compText.includes("GBZ 2.1"), "should contain GBZ 2.1 hit");
    assert.ok(compText.includes("https://autochemsds.com"), "should cite autochemsds.com");
    console.log("check_china_regulations OK (chars:", compText.length, ")");

    // 2. Second call must hit local cache
    const compCached = await client.callTool({
      name: "check_china_regulations",
      arguments: { identifier: "71-43-2" },
    });
    assert.ok(compCached.content[0].text.includes("local MCP cache"), "second call should hit cache");
    console.log("Local MCP cache hit OK");

    // 3. Resolve CAS
    const casRes = await client.callTool({
      name: "resolve_cas_number",
      arguments: { query: "乙醇" },
    });
    assert.ok(!casRes.isError && casRes.content[0].text.includes("64-17-5"), "should resolve ethanol to 64-17-5");
    console.log("resolve_cas_number OK");

    // 4. Structured SDS with section filter
    const sdsRes = await client.callTool({
      name: "get_sds_structured",
      arguments: { identifier: "64-17-5", lang: "zh", sections: [2, 14] },
    });
    assert.ok(!sdsRes.isError, "get_sds_structured should succeed");
    const parsed = JSON.parse(sdsRes.content[0].text);
    assert.ok(parsed.sections.section_2_hazard_identification, "section 2 present");
    assert.ok(parsed.sections.section_14_transport_information, "section 14 present");
    assert.equal(parsed.sections.section_11_toxicological_information, undefined, "unrequested section filtered out");
    console.log("get_sds_structured (filtered sections) OK");

    // 5. GHS & Transport Summary (reuses cache from step 4)
    const sumRes = await client.callTool({
      name: "get_ghs_and_transport_summary",
      arguments: { identifier: "64-17-5", lang: "zh" },
    });
    assert.ok(!sumRes.isError && sumRes.content[0].text.includes("local MCP cache"), "summary should reuse cached structured SDS");
    console.log("get_ghs_and_transport_summary (cache reuse) OK");

    // 6. Markdown SDS
    const mdRes = await client.callTool({
      name: "get_sds_markdown",
      arguments: { identifier: "64-17-5", lang: "en" },
    });
    assert.ok(!mdRes.isError && mdRes.content[0].text.length > 500, "get_sds_markdown should return markdown");
    console.log("get_sds_markdown OK (chars:", mdRes.content[0].text.length, ")");

    // 7. ResourceTemplate read (reuses cache from step 6)
    const resRead = await client.readResource({ uri: "autochemsds://sds/en/64-17-5" });
    assert.ok(resRead.contents[0].text.length > 500, "readResource should return markdown");
    console.log("readResource OK (chars:", resRead.contents[0].text.length, ")");

    // 8. Prompt get with unified `identifier` arg
    const promptRes = await client.getPrompt({
      name: "china_chemical_compliance_audit",
      arguments: { identifier: "71-43-2" },
    });
    assert.ok(promptRes.messages[0].content.text.includes("71-43-2"), "prompt should include identifier");
    console.log("getPrompt (identifier) OK");

    console.log("ALL MCP SMOKE TESTS PASSED!");
  } finally {
    await client.close();
  }
}

run().catch((err) => {
  console.error("MCP smoke test failed:", err);
  process.exit(1);
});
