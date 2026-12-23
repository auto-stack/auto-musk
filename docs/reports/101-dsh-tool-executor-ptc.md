# PLAN-101 交付报告 · `@deepseek-ai/dsh-tool-executor-ptc` 执行器与调用调度（第 2/2 片，闭合 10/10）

- **状态**: 已完成并通过独立只读复审（R1 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 4`）
- **功能提交**: `1d5cdf2`（`plan-101-dev`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/core/tool-executor-ptc/src/{ptc-calls,ptc,index}.ts`（整包 10/10 闭合，`scc_deferred_sources = []`；与 `PLAN-100` 合计 Vitest `245/245`）
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；`[package_imports]` 校验 `cordis.index`，显式子路径 `dsh_tools.pipeline` 按 `tool-executor-native` 惯例使用）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 101` | `PASS`（`manifests=397`, `vendor=9`, `symbols=9`, `scc_deferred_sources=[]`） |
| `compare 101` | `PASS`（Vitest `179/179`, `pending=0`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `a2r_dispatches=1`, `legacy_dispatches=0`, `bin_sha256=1e11f7611f75af05`） |
| `test_dsh_101_tool_executor_ptc.py` + `011` | `7/7 OK`（`Ran 7 tests in 3010.151s -> OK`，2 负例 + 5/5 非等价变异被杀 + 4/4 verify 契约） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 4` |

## 关键记录

- **关键问题修复**：
  - `ptc.at` `pt_settle_entry` 中 `fbox.taskRef` 改为指向 `tracked`（而非 `ltask`），消除 `logWork` 无法移除导致的 `pt_drain_log_work` 死循环风险。
  - `ptc.at` `pt_after_cwd` 的 `setup_threw` 分支补齐 `pt_cleanup_outer_listener(fin_box)`，确保同步抛出时亦清理外层 `abort` 监听。
  - `ptc.at` 补齐 `agent.share()` 与 `runtime.share()` 两处漏共享；`ptc_calls.at` 将 `delete_prop` 修正为 `delete_own`、`pc_str_in_keys` 参数修正为 `List<Str>`、`sigs.push(signal.move)`。
  - 纯 Auto 编译适配：重命名保留字 `spec`、移除 `index.at` 重复私有 `use`、合并 `pt_build_flavor` 多行前导 `+`、替换探针 `is_falsy()` / `Context.create()` 为 `is_truthy()` / `Context.new()`。
  - 双端探针修正：`ToolCallId`、`ToolCallBlock`（`{ type: 'tool-call', id, name, arguments }`）、`ToolBatchResult.results[0].result`、`echo` 输出 schema `additionalProperties: false`、`tools/post-execute` 透传 `next()` 且显式返回 `kind: 'accept'`、`c3_run` 改用无重入 `promise_then` 链。
- 4 项非阻塞记录（`pt_drive_step` 同步抛错 `try/catch`、`pt_drain_dispatches` 拒绝传播、`rstate_or_box` 冗余包装、`pt_is_ws_cp` 稀有 Unicode 空白）见复审报告，留待后续清理。
