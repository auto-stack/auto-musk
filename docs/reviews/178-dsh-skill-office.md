# PLAN-178 独立复审报告：`@deepseek-ai/dsh-skill-office`

- **Reviewed Commits**: `eca19cc`（首轮 `BLOCK`：3 阻塞）→ `071c91f`（次轮 **`PASS`**，0 阻塞）
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewer**: Independent read-only reviewer (`da400bec-4ed4-40b0-836b-7e0844870ebd`)
- **Verdict**: **`PASS`**（0 阻塞问题）

## 首轮阻塞问题与修复（`071c91f`）
1. **非字符串 YAML `description` 误接受**：新增 `so_is_non_string_yaml_scalar(...)`，未加引号的 `null`/`true`/`false`/数字/`.inf`/`.nan` 均返回 `""` 并抛出 `skill-office: <path> has no description`（加引号标量保持字符串）。
2. **`null` / 裸标量 frontmatter 报错文本不一致**：`so_parse_frontmatter_desc` 跟踪 `seen_mapping` 与 `scalar_count`，允许纯标量 frontmatter 返回 `""` 并抛出 `has no description`。
3. **正文 CRLF 被归一化为 LF**：重写 `so_parse_skill` 直接在原文匹配 `/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u` 并保留正文原始行尾（同时拒绝 `---\n---\n` 空分隔符）。
4. **非阻塞改进**：`apply()` 使用 `has_asset_root` 对齐 JS `??` 语义（仅在 `null`/`undefined` 时回退默认路径）。
5. **双端覆盖**：TS 探针与 Auto 规格新增 `preservesCrlf`、`pptxHasNoDescWarn`、`xlsxHasNoDescWarn`。

## 检查项与验证证据
- `source_blob=f66f59b5053a49e8f8d9305e5f62db6fb458e401`、`test_blob=035ebe9e29a61ba79be9f97b7f3bae3bdc979813`、`package_manifest_blob=f34151abc5e82d465231f1926404c77b72af43ca`。
- `[leaves."178"]`（`scc_deferred_sources = []`）与 `PLAN_SPECS["178"]` 严格位于 `"201"` 之前。
- 0 `.rs`、0 `.pyc`、0 CRLF、0 禁用 token。
- `eca19cc`：`check-source 178` `PASS`（`symbols=6`）、`compare 178` `PASS`（`vitest=27/27`, `auto_cases=3`, `traces=6`, `bin_sha256=7f90ca941a8eaed5`）、`tests.test_dsh_178_skill_office` `4/4 OK`（`1149.767s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）。
- `071c91f`：`test_01_check_source_and_purity` + `test_04_compare_parity` `2/2 OK`（`235.311s`，5 个变异锚点未变）。
