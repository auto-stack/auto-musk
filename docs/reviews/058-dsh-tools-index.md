# PLAN-058 独立复审报告 · `@deepseek-ai/dsh-tools` 批处理调度、执行管线、服务注册表与入口桶（第 2/2 片）

- **复审结论**：**`PASS`**
- **blocking_findings**：`0`
- **non_blocking_findings**：`5`
- **被审提交**：`19848f2`（分支 `plan-058-dev`，worktree `D:/autostack/.wt/musk-058/auto-musk`，基于 `main` @ `2a7e244`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：`PLAN-058 Independent Reviewer`（`038d3e78-aa76-4b61-8b77-8c526ce89e0c`，只读）

## 已核验通过项

- **基线与上游指纹**：`upstream/dsh.lock` `[leaves."058"]` 全部 blob SHA 与固定 RC5 精确一致（`package.json`: `7fd6fe99f698`, `index.ts`: `0cb307d1cb40`, `tools.spec.ts`: `8f4455c62142`, `batch.ts`: `e9a378d997e6`, `pipeline.ts`: `1a13c087481c`），`scc_deferred_sources = []`，闭合 `packages/core/tools` 全部 `10/10` 源文件。
- **逐文件语义对齐**：
  - `batch.at` vs `batch.ts`：`maxParallelToolCalls` 非整数 / `< 1` 在 `try` 外抛 `RangeError`；`parseArguments` 将 `""` 映射为 `{}` 并保留非法 JSON 原始字符串（严格 UTF-16 解析器，`__proto__` 经 `define_data_descriptor` 写入，拒绝尾随非空白字符）；滚动并发池在启动前重分类后续调用、调度失败时 `allSettled` 排水在途调用、取消时合成 `TOOL_ABORTED_BEFORE_DISPATCH` 跳过记录、有 `log` 时追加 `tool/call` 与 `tool/result`（`sourceEventSeqs: [callSeq]`）、调度错误包装为含部分结果的 `ToolBatchExecutionError`。
  - `pipeline.at` vs `pipeline.ts`：`executionMode` 仅在精确布尔值 `true` 时放行（fail-closed）；`createExecution` 在快照参数前绑定 `finalizeContent`/`projectContent` 并处理 rejected+aborted 收尾；`prepare` 依次执行 `tools/pre-execute`、`serviceAsk`（`APPROVAL_UNAVAILABLE`/`APPROVAL_REJECTED`/`APPROVAL_CANCELLED`）、`checkGuards` 与取消判定；`dispatch` 融合 caller+wrapper 信号并清理、置 `bodyInvoked`、分类取消、规范化非典型环绕包装结果、合并 `deferredContexts`、并保证 `ToolOutputError` 留在 `post-result`；`complete` 运行 `contentProjectors` 与 `tools/post-execute`（拒绝同时设 `value`+`content` 或在错误分支替换 `value`，`block` 时丢弃 deferred contexts）；`finish` 执行双物化 + `finalizeContent`；`notifyResult` 遵守 `cordis` `v_dispatch_bound` 契约（核对 `vendor/cordis/src/runtime.at:4929-4942`），仅向回调传入 `[exec, result]` 并将同步/异步异常记录到 `ctx.logger.warn`。
  - `index.at` vs `index.ts`：`ToolsService`（`static inject = ['systemPrompt']`、`static Config` 含 `mode`/`maxParallelSubCalls` `z.never()`）、`ToolRuntime` 别名、`register`、`restrict`（仅 scoped、非空、禁 `RUN_CODE_NAME`、UTF-16 排序未知名称）、`view`（继承 + 限制交集 + 本层豁免）、`executable`/`resolve`（含 `signal.throwIfAborted()`、`ToolActivationError`、销毁/注册身份失效判定）、`schemas`/`definitions`、`setExecutor`、`execute`、`guard`/`checkGuards` 精确对齐。
  - 入口桶再导出：`contracts` `30/30`、`executor` `8/8`、`json_schema` `11/11`、`presentation` `22/22`、`schema` `19/23`（4 项纯类型标记见非阻塞观察 #1）；正确排除 `pipeline.at`、`batch.at` 与 `error_codes.at`。
- **`tools/dsh/verify.py` 跨期依赖修复**：在 `PLAN_SPECS["057"].auto_pac_deps` 增补 `("dsh_scope", "packages/core/scope")`（1 行，最小且精确，对应 `packages/core/tools/pac.at:10` 新增依赖；`dsh_timeout` 已在 L2406）。
- **纯净度与约定**：`packages/core/tools/` 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 TODO/调试打印、全部 15 个改动文件 LF-only（`0` CRLF）、全部跨包 `use` 仅经 `<pkg>.index.*`、`BatchCb`/`PipelineCb`/`ToolsCb` 均为 2 字段、`TAG_*` 与 `vendor/cosmokit/src/misc.at:5-20` 完全一致。
- **负控与变异测试**：`tests/test_dsh_058_tools_index.py` 的 2 项源锁/桶越权负控与 4 项语义变异（`neg-index-allows-run-code`, `neg-pipeline-mode-truthy`, `neg-pipeline-skips-guards`, `neg-batch-skips-max-parallel-check`）均命中真实生效逻辑、非空洞。
- **已核验收据（只读）**：
  - `cmp058_green`：`exits` 全 `0`、`first_diff=null`、`vitest=208/208`（`pending=0`，`activation`/`execution-mode`/`properties`/`scoped`/`tools` 全部 `passed`）、`auto_cases=4`、`ts_cases=4`、`traces=8`、`proof.engine="a2r"`、`legacy_dispatches=0`、`a2r_dispatches=1`、`binary_sha256=391e559ec9568bfb`、`ts_resolved_imports` 覆盖全部 10 个 `packages/core/tools/src/*.ts`。
  - `cmp057_fix`：`vitest=36/36`、`auto_cases=4`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`binary_sha256=108b70f59e26136b`。
  - 回归收据：`056`（`28/28`, `9d81b3b81f1296e9`）、`055`（`22/22`, `50d75b96472edf35`）、`049`（`87/87`, `2ad493a82934983a`）、`052`（`475/475`, `5cddbe4219370e20`）、`043`（`60/60`, `69c4e9c1696a5de9`）、`027`（`skip(probe)`, `18783788d1733234`），全部 `first_diff=null`、`engine="a2r"`、`legacy_dispatches=0`。

## 非阻塞观察（`non_blocking_findings: 5`）

1. `packages/core/tools/src/index.at:76-94` vs `index.ts:412` & `schema.at:63-69`：缺少 4 项纯类型标记再导出（`ParameterJsonSchema`, `InferValue`, `InferArgs`, `DefineToolOptions`），无运行时或类型探针影响；后续可按需补齐 1:1 桶导出。
2. `packages/core/tools/src/batch.at:378-380`：`jp_parse_number` 中 `fv * jp_pow10(total_exp)` 未对 `fv == 0.0d` 短路；极值输入 `"0e400"`/`"-0e400"` 会因 `jp_pow10(400)` 溢出产生 `NaN`。后续可加 `if fv != 0.0d && total_exp != 0`。
3. `packages/core/tools/src/contracts.at:93-103, 131`：`k_tool_output_error()` 使用全局符号注册表 `JsSymbol.for_key("dsh.tools.ToolOutputError")`（不可写/不可枚举/不可配置）而非模块私有 `JsSymbol.unique(...)`。
4. `packages/core/tools/src/index.at:1105-1110`：`ts_prompt_tools` 仅在 `description.knownNames === undefined` 时回退而非 nullish（`??`），显式 `null` 不会回退至 `this.view(scope).knownNames`。
5. `packages/core/tools/src/pipeline.at:458`：`is_unclassified_cancellation` 使用 `error.raw == reason.raw` 而非 `pl_same_obj(error, reason)`，弱身份包装对象场景可改用 `pl_same_obj`。
