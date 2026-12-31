# AutoChemSDS MCP Server（中文说明）

[![npm 版本](https://img.shields.io/npm/v/autochemsds-mcp.svg)](https://www.npmjs.com/package/autochemsds-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-brightgreen.svg)](https://nodejs.org)
[![MCP Compatible](https://img.shields.io/badge/MCP-Model%20Context%20Protocol-purple.svg)](https://modelcontextprotocol.io)
[![官网 AutoChemSDS](https://img.shields.io/badge/%E5%AE%98%E7%BD%91-AutoChemSDS.com-1a73e8.svg)](https://autochemsds.com/)

> **[AutoChemSDS](https://autochemsds.com/) 官方 MCP Server（Model Context Protocol）** —— 让 Claude Desktop、Cursor、Windsurf、Cline、VS Code、Antigravity 等 AI 工具免密钥直连全球化学品 **中英文 SDS/MSDS（中国 GB/T 16483 & GB 30000 / 联合国 UN GHS Rev. 11）**，并支持 **单化学品一键穿透查询中国全部 10+1 套官方监管名录**。

[English README](./README.md) · [AutoChemSDS 官网首页](https://autochemsds.com/) · [中国监管名录一键查询](https://autochemsds.com/catalog/hazardous-chemicals) · [GB 18218 重大危险源 R 值计算器](https://autochemsds.com/tools/gb18218) · [开放 API 文档](https://autochemsds.com/api-docs.html)

---

## 核心特性

1. **0 密钥 · 免注册**：无需申请 API Key，配置即用。
2. **中英双标准 SDS**：支持中国国标 **GB/T 16483 / GB 30000**（`lang="zh"`）与联合国 **UN GHS Rev. 11**（`lang="en"`），提供低 Token Markdown 与按章节裁剪的结构化 JSON（特别适合配合公司 Word/Excel 模板让 AI 自动填表）。
3. **一键穿透中国 11 项官方监管名录**（`check_china_regulations`）：
   - 《危险化学品目录（2026版）》（含 2022 柴油调整、2026 新增 5 项、剧毒标记）
   - 《易制爆危险化学品名录（2017年版）》
   - 《易制毒化学品的分类和品种目录》（2025-12-31 版）
   - 《重点监管的危险化学品名录（第一、二批）》
   - 《高毒物品目录（2003年版）》（54 种）
   - 《各类监控化学品名录》（工业和信息化部令第52号，含官方豁免例外）
   - 《工作场所有害因素职业接触限值》（GBZ 2.1—2019 含第1、2号修改单，411 项 OELs + 29 项 BELs）
   - 《麻醉药品和精神药品品种目录（2025年版）》（524 项）
   - 《中国严格限制的有毒化学品名录（2023年版）》（9 大类）
   - 《优先控制化学品名录（第一、二、三批）》（PC001–PC063，63 种/类）
   - 《危险化学品重大危险源辨识》（GB 18218-2018 表 1 共 85 项临界量 Q 与校正系数 β）
4. **内置本地缓存，省额度**：默认 30 分钟内存缓存（最多 200 条），同一会话重复查询同一化学品不重复消耗每日 35 次免费额度。

---

## 快速接入

在 Claude Desktop、Cursor、Windsurf、Cline 或 Antigravity 的 MCP 配置文件中添加：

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

### 从源码构建运行

```bash
git clone https://github.com/Huyiton/autochemsds-mcp.git
cd autochemsds-mcp
npm install
npm run build
```

---

## 内置 MCP 工具列表

| 工具名 | 参数 | 说明 |
| :--- | :--- | :--- |
| `get_sds_markdown` | `identifier`, `lang` (`"zh"` \| `"en"`) | 获取紧凑 Markdown 版 16 部分 SDS，附带官网免费交互页与 Word (`.docx`) 下载链接 |
| `get_sds_structured` | `identifier`, `lang`, `sections?` | 获取结构化 JSON，支持 `sections: [2, 8, 9, 14]` 按需裁剪章节，适合 AI 模板填报 |
| `check_china_regulations` | `identifier` | 一键核查单一化学品在中国 10 套官方监管名录 + GB 18218 表 1 中的全部收录结论 |
| `get_ghs_and_transport_summary` | `identifier`, `lang` | 提取 GHS 分类、象形图、H/P 语句、UN 编号、运输分类、包装类别、闪点/沸点及限值 |
| `resolve_cas_number` | `query` | 将中英文化学品名称或别名解析为标准 CAS 编号 |

### 内置 Prompts 与 Resource

- `fill_company_sds_template`：引导 AI 严格按 AutoChemSDS 数据填充企业自定义 SDS 模板（禁止编造数值）。
- `china_chemical_compliance_audit`：一键输出“中国全名录监管审查 + GHS/运输安全摘要”综合合规简报。
- `autochemsds://sds/{lang}/{identifier}`：只读 Markdown SDS 资源模板。

---

## 常用在线工具直达

- [AutoChemSDS 中文首页](https://autochemsds.com/) — 全球化学品免费 SDS 查询与 Word 下载
- [中国化学品监管名录一键查询](https://autochemsds.com/catalog/hazardous-chemicals) — 一次查清 11 项名录收录
- [GB 18218-2018 重大危险源 R 值计算器](https://autochemsds.com/tools/gb18218) — 自动读取 GHS 对照表 1/表 2 算 R 值
- [GBZ 2.1—2019 职业接触限值查询](https://autochemsds.com/catalog/gbz2-1) — 411 项 OELs + 29 项 BELs
- [UN 编号与危险货物运输查询](https://autochemsds.com/un) — 2,337 个 UN 编号多维筛选
- [开放 API 与 AI 填表指南](https://autochemsds.com/api-docs.html)

## 免责声明与许可

数据仅供 EHS 合规参考，正式生产与商业使用前请由具备资质的专业人员复核。开源协议：MIT。
