# PLAN-170 独立复审报告：`@deepseek-ai/dsh-tool-bash-persistent`

- **Reviewed Commit**: `85b6c68` (`plan-170-dev`)
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewer**: Independent read-only reviewer (`9afe6579-6c29-456f-8479-676e1c4d7820`)
- **Verdict**: **`PASS`**（0 阻塞问题）

## 检查项与结论
1. **上游锚点与 Blob 一致性**：`package.json` (`ef88f3d9343e2740aaf4ea080275ae7e8a60c5c9`)、`src/index.ts` (`ac8d11ef771775cbb4217304312ebb6c961bc7d7`, 488L)、`tests/tools.spec.ts` (`67930996434877a52471d1dff039f9489a19e782`) 全部与 lock/map 一致。
2. **源码等价性与加固核验**：
   - `name`、`inject_services`、`Config`/`config_schema`、`apply` 校验及 `TAG_FLOAT` 安全整数归一化 / `is_nullable` 默认值检查与上游对齐。
   - `TRUNCATED_MESSAGE`（`grep -n`）、`SHELL_RESET_MESSAGE`、`TIMEOUT_STATUS_MARKER`、`TIMEOUT_CODE`、`quote_for_bash`、`tbp_wrap_command` 逐字对齐。
   - `tbp_trim_trailing_nls`（剔除全部尾部 `\r?\n`）、`tbp_parse_bash_status`（`^(\d+)\r?\n` 无尾随空格）、`tbp_command_output`/`tbp_partial_output`（无 wrapper 剥离）全部对齐。
   - `tbp_utf16_len`/`tbp_truncate_no_split` 纯 Auto UTF-16 标量截断，零 `str_to_utf16` 调用。
   - `tbp_render_captured` 对所有 `TAG_INT` 退出码（含 `0`）输出 `[Command finished with exit code N]`；超时追加 `TIMEOUT_STATUS_MARKER`。
   - `stty -echo; set +H` 初始化握手在 `exited`/`timeout` 时抛出 `TerminalError(..., "INIT_REJECTED")`；`sh_st.creating` 原地清理；15 处 `tbp_disarm(dl)` 覆盖全部退出与抛错路径。
3. **元数据、纯净度与验证证据**：
   - `PLAN_SPECS["170"]`、`[leaves."170"]` 均严格位于 `"201"` 之前。
   - 0 `.rs`、0 CRLF、0 禁用 token、外部导入仅走 `*.index.*` barrel。
   - `check-source 170`: `PASS`（`manifests=397 vendor=9 symbols=4`）；`compare 170`（加固前）`vitest=26/26 auto_cases=3 traces=6 bin_sha256=64f1a54f799e9089`；加固后 `tests.test_dsh_170_tool_bash_persistent` `test_01`/`02`/`04` PASS（`1260.810s`）、`test_03_mutations_killed` PASS（`801.355s`，5/5 变异全部被 `"TS vs Auto divergence"` 击杀）。

## 非阻塞备注
1. `tbp_is_pos_safe_int` 使用 `fv.to(int)` 而非 `fv.to(i64)`（高于 `i32::MAX` 的整数会被拒绝；不影响实际超时/输出上限范围）。
2. `apply` 对非字符串 `backendType`/`description` 静默回退默认值。
3. `tbp_pause` 默认返回 `promise_resolve(undefined)`（确定性测试适配，可经 `_tbp_pause_hook` 注入）。
4. `dispose_close_live` 未清空 `liveOwners`（dispose 后无害）。
5. 3 条 Trace 未直接触发 `timedOut` 与 `tbp_disarm`-on-throw 分支（已由上游 Vitest 与静态核查覆盖）。
