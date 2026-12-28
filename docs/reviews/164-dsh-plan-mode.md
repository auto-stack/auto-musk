# PLAN-164 独立复审报告 · `@deepseek-ai/dsh-plan-mode`

- **裁决**：`VERDICT: PASS`（两轮复审闭环）
- **阻塞项**：`0`
- **非阻塞项**：`3`
- **复审对象**：`plan-164-dev`（初审 `e15741e` `BLOCK` → 修复 `954085c` `BLOCK` → 终审 `fe5c5bf` `PASS`，`D:/autostack/.wt/musk-164/auto-musk`）
- **复审代理**：`bf33415f-cefd-4c0f-9599-de4c05941277`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## 复审发现与修复闭环

1. **初审阻塞（已修复于 `954085c`）**：`pm_trim_js` 复用 `vendor/cosmokit/src/string.at:295` 的 `str_to_utf16` 导致按 UTF-8 字节长度循环调用标量 `char_at(i)` 并在尾部补 `0`（NUL），破坏多字节字符与 `\u00A0` / `\u3000` 裁剪。核实 `a2x-rust/src/coll.rs:1622-1645` 语义（`s.len()` 为 UTF-8 字节长度，`char_at(i)` 与 `slice(start, end)` 为 Unicode 标量索引）后，移除 `str_to_utf16` 依赖，改为 `byte_pos < total` 循环 + 标量索引 `char_lo`/`char_hi` 切片，并在双端 `case_1` 增加 `cjkCfg`（`"  设计 — Plan  "`）与 `nbspOffWanted`（`"\u00A0off\u3000"`）回归断言。
2. **复审阻塞（已修复于 `fe5c5bf`）**：`pm_is_hash_heading_line`、`pm_first_heading` 与 `tool_execute` 冗余 `first_nl` 循环仍混用 `.len()` 字节长度与标量 `.slice()`。已新增 `pm_char_count(s)` 统一标量计数，以 `char_at` + `pm_is_js_ws` 重写标题判定与提取，并删除 `tool_execute` 冗余回退循环。

## 非阻塞发现

1. `packages/plan/plan-mode/src/index.at:1007`（`PlanModeController.create`）：传入 `undefined` 配置时抛 `"PlanModeConfig needs a string \`section\`"`，上游默认 `{ section: '' }` 后抛 `"non-empty \`section\`"`。
2. `packages/plan/plan-mode/src/index.at:618`（`pre_step_after`）：`pm_warn` 未附带捕获错误对象格式化（`: %o`, `error`）。
3. 差分探针覆盖 `resolveConfig`、`planProjectionDefinition`、`PlanModeController.get`/`set`、`/plan` 命令处理器（含带附件拒退 `/plan off`）及 CJK/`\u00A0` 裁剪；`exit_plan_mode`、`agent/pre-step` 叙述/重试与 `plan:policy` 由 82 项上游 Vitest 覆盖。

## 核验结论

- 范围与纯净度：零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`；所有外部导入均为 `*.index.*` 桶路径。
- 锁文件与映射：5 个上游 blob 哈希一致，`symbols=8`（`types.toml` 2 + `client.toml` 0 + `index.toml` 6）；4 套上游 spec 全量接线（`expected_vitest_count=82`）。
- 变异测试：5 项唯一锚点变异全部被 `"TS vs Auto divergence"` 击杀（含修复探针 `attachments` 服务后的 `skip_off_attachments_error`）。
- 关联技术债（范围外）：`vendor/cosmokit/src/string.at:295`（`str_to_utf16` 按字节长度调用 `char_at`）与 `packages/feedback/message-feedback/src/index.at:160-175` 的同类 trim 实现需后续单独立项修复。
