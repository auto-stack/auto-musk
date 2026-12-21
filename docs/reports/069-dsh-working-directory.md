# PLAN-069 交付报告 · `@deepseek-ai/dsh-working-directory`

- **状态**：已完成并经独立复审通过（`VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-working-directory`（整包闭合 `2/2`；`scc_deferred_sources = []`；解锁 61 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/069-dsh-working-directory.md) · [复审](../reviews/069-dsh-working-directory.md) · [index 映射](../../upstream/maps/packages/session/working-directory/src/index.toml) · [error 映射](../../upstream/maps/packages/session/working-directory/src/error.toml)

## 交付内容

- `packages/session/working-directory/pac.at`：纯 Auto 包定义，复用 `cosmokit`、`schemastery`、`cordis`、`dsh_brand`、`dsh_error`、`dsh_timeout`、`util_values`、`util_crypto`、`dsh_typert_protocol`、`dsh_llm`、`dsh_scope`、`dsh_session`、`dsh_session_projection`、`dsh_system_prompt`、`dsh_fs_patch`、`dsh_sandbox`、`dsh_fs`。
- `packages/session/working-directory/src/error.at`：`working_directory_error_codes`（3 项）、`WorkingDirectoryError`（继承 `js_harness_error_proto()`、保留可选自有 `cause`）与 `is_working_directory_error`。
- `packages/session/working-directory/src/index.at`：`WorkingDirectoryService`（Cordis `Service('workingDirectory')`、`Config` Schemastery `~standard.validate`、`working_directory_set_cwd`、`wd_is_absolute`、`workingDirectory` 投影含 `wire`、`systemPrompt` `'working-directory:current'` 与前置 `system-prompt/assemble` 钩子、`get`/`ensure`/`set` 串行化与 `abort_signal_any`、`working-directory/access` 瀑布流、通知与 warn-without-revert、生命周期 `abort` 与排空）。
- `packages/session/working-directory/tests/working_directory.spec.at`、`tools/dsh/probes/working-directory{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`（`[leaves."069"]` + `error.ts` peer）、2 份 `.toml` 映射、`tools/dsh/verify.py`（`PLAN_SPECS["069"]`）、`tests/test_dsh_069_working_directory.py`。

## 验证结果

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 069` | PASS（`manifests=397`, `vendor=9`, `symbols=3`, `scc_deferred_sources=[]`） |
| `verify.py compare 069`（基线 `29ac2ff`） | PASS（`vitest=26/26`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=7c7974e3851552a8`） |
| `tests/test_dsh_069_working_directory.py` | `3/3 OK`（1484.814s；含 2 项负控 + 4 项语义变异） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（220.591s） |
| 跨计划回归（`068`/`067`/`066`/`053`/`049`/`048`/`027`） | 全部 PASS（`5/5`, `29/30`, `24/24`, `81/81`, `87/87`, `139/139`, `skip(probe)`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 5`） |

## 排障记录

1. `[leaves."069"].depends_on` 补齐 `"002"`（`@deepseek-ai/dsh-error`），精确固定 Vitest `26/0/26`（`working-directory.spec.ts` + `admission.spec.ts`）。
2. 移除 `index.at` 重复 `use error.working_directory_error_create`（`pub use` 已导入），修复 `spec` 中 `!gp(state, "active").as_bool()` 优先级解析。
3. `c_bad` 用例补齐 `drain_microtasks()` 与插件名；`logger.warn` 改经 `proxy_set` 写入 Cordis 可调用代理；TS 探针在 `dispose()` 前缓存 `const wd = ctx.workingDirectory`，确保双端共同验证 `WorkingDirectoryError`/`WORKING_DIRECTORY_UNAVAILABLE`。

## 后续遗留（非阻塞）

见[复审报告](../reviews/069-dsh-working-directory.md) `[N1]`–`[N5]`。
