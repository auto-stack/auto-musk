# PLAN-173 独立复审报告：`@deepseek-ai/dsh-tool-lsp`

- **Reviewed Commits**: `6113107`（首轮 `BLOCK`：1 阻塞）→ `9eb08b8`（次轮 **`PASS`**，0 阻塞）
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewer**: Independent read-only reviewer (`9622743c-e61d-4e02-83d2-5d57ebd50bb2`)
- **Verdict**: **`PASS`**（0 阻塞问题）

## 首轮阻塞问题与修复（`9eb08b8`）
- **原阻塞项**：`packages/lsp/tool-lsp/src/index.at` 中 `tl_dispatch("execute", ...)` 与 `tl_dispatch("after_ws", ...)` 在参数非法或 `workingDirectory.ensure` / `lsp.query` 同步抛错时直接抛出，而非返回 rejected Promise（与上游 `async execute` 不一致）。
- **修复**：引入 `cordis.index.take_thrown_val`，为 `parse_lsp_args`、`workingDirectory.ensure`、`lsp.query` 均补上 `try/catch -> promise_reject(take_thrown_val(m))`；并在 `tools/dsh/probes/dsh-tool-lsp.ts` 与 `packages/lsp/tool-lsp/tests/dsh_tool_lsp.spec.at` 同步增加 `badArgs` 的 rejected Promise 断言。次轮复审确认完全关闭，且 5/5 变异锚点保持不变。

## 检查项与结论
1. **上游锚点与 Blob 一致性**：`package.json` (`8ee6dc7b8f5b1644f07810e55a15f4e16173490e`)、`src/render.ts` (`59fd8b273b62df610015c3a0aadd1a79402bb396`)、`src/index.ts` (`3a3314a44e97ff08bcecce405d6020c4f11c2048`)、`tests/render.spec.ts` (`44a05f40b2279a5c687546917d40bfa377525d55`) 全部与 lock/map 一致。
2. **源码等价性**：`render.at`（参数 1→0 坐标校验与 `TAG_FLOAT` 安全整数归一化、`format_locations`/`format_hover`/`ru_bound_result`、完整 `file:` URI 双世界解析与相对路径规范、`present_lsp_call`）与 `index.at`（重导出、`name="tool-lsp"`、4 项 `inject`、无 default export、`Config`/`apply` 同步校验、`tool:lsp`/`TOOL_LSP`、`LSP_WORKSPACE_REQUIRED`、`output.{schema,render}` + `assert_never`）全部对齐。
3. **纯净度、并发隔离与验证证据**：
   - 0 `.rs`、0 `.pyc`、0 CRLF、0 禁用 token、跨包导入均走 `*.index.*` barrel。
   - `[leaves."173"]`（`scc_deferred_sources = []`）与 `PLAN_SPECS["173"]` 严格位于 `"201"` 之前，未触碰 Desktop 负责包。
   - `check-source 173`: `PASS`（`manifests=397 vendor=9 symbols=14`）；修复后 `compare 173`: `PASS`（`vitest=51/51`, `auto_cases=3`, `traces=6`, `bin_sha256=28d400daca14497c`）；修复前 `tests.test_dsh_173_tool_lsp` `test_01`/`02`/`04` 与更新第 5 组锚点 `skip_inject_working_directory` 后的 `test_01` + `test_03`（`2/2 OK`, `1378.228s`, 5/5 变异击杀）全部通过。

## 非阻塞备注（8 项）
1. `index.at:106-126`：`tl_pos_int` 将非定时器配置浮点整数上限限制在 `MAX_TIMER_DELAY_F64`。
2. `render.at:377`：`ru_decode_pathname` 保留 `>= 128` 字节百分比转义原文，且拒绝 `%01`-`%08`/`%0B`/`%0C`/`%0E`-`%1F`/`%7F`。
3. `render.at:261-330`：`ru_parse_file_url` 若干未覆盖边缘情形（`%`/`:` 校验、双斜杠盘符 `file://C:/...`、多斜杠 `file://///a.ts`）。
4. `render.at:493-523`：`outside` 分支返回未折叠 `..` 的原始 `target_path`。
5. `render.at:591`：`format_locations` 将负 `max_locations` 钳位为 `0`。
6. `render.at:669-687`：`present_lsp_call` 对原始小数坐标截断为整数。
7. `index.at:251`：`after_query` 将 `undefined` hover 也映射为 `null`。
8. 归档计划已更新为最终实测状态。
