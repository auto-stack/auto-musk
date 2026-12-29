# PLAN-171 独立复审报告：`@deepseek-ai/dsh-tool-fs-search` Core (Slice 1/2)

- **Reviewed Commit**: `c9dac4a47ed9b05ed84b88c6afb9e74822744013` (`plan-171-dev`)
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewer**: Independent read-only reviewer (`e488f6b9-0f43-49cd-acda-9a679317a1aa`)
- **Verdict**: **`PASS`**（0 阻塞问题）

## 检查项与结论
1. **上游锚点与 Blob 一致性**：`package.json` (`9c4c8a1b688cc169e3695393c26fc9416a5a3fef`)、`direct-call.ts` (`d2eaa83c3724cb4ece550167105467735ee70e8a`)、`search-core.ts` (`970846b99a6d00d1a2f1fa259d0250f6e7fab64f`)、`presentation.ts` (`5597c743788e3bac7a5d60f71f50fe479d1bc4db`)、`tests/presentation.spec.ts` (`ab60ca93b08ad1c66d06dd0287dd1fba88272921`) 全部与 lock/map 一致。
2. **源码等价性**：
   - `direct_call.at` 完整对齐 7 项守卫（`kind === 'accept'`、`content === undefined`、`!hasOwn('value')`、`exec.parent === undefined`、`exec.name === tool.name`、`!result.isError`、`ctx.tools.get(exec.name, exec.agent) === tool`）并返回 `result.value`。
   - `search_core.at` 对齐 5 项常量、`resolve_rg_path` 重导出、`SearchError` 继承 `HarnessError`、`run_ripgrep` 退出码/stderr 分类/溢流/abort/清理、`to_workdir_relative`、`preview_line`（纯 Auto UTF-8 标量截断）、`retain_grep_matches`/`retain_glob_paths`、`try_save_formatted_result` 错误收敛。
   - `presentation.at` 对齐 `group_matches_by_file`、UTF-8 字节上限 `pr_cap_meta_bytes`、`grep_search_meta`、`glob_search_meta`、`search_view_from_meta`。
3. **纯净度、并发隔离与验证证据**：
   - 0 `.rs`、0 CRLF、0 禁用 token、跨包导入均走 `*.index.*` barrel。
   - `PLAN_SPECS["171"]`、`[leaves."171"]` 严格位于 `"201"` 之前，未触碰 Desktop 负责包。
   - `check-source 171`: `PASS`（`manifests=397 vendor=9 symbols=18`）；`compare 171`: `PASS`（`vitest=22/22 auto_cases=3 traces=6 bin_sha256=b8b21f280a1eb11e`）；`tests.test_dsh_171_tool_fs_search_core`: `4/4 OK`（`1099.510s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）。

## 非阻塞备注（10 项，留作 PLAN-172 / 后续关注）
1. `direct_call.at:67`：`container_id()` 对非对象/非数组类型均返回 `-1`（`ToolDefinition` 对象场景安全）。
2. `search_core.at:732, 742, 769`：`try_save_formatted_result` 三处早退返回裸 `undefined` 而非 `promise_resolve(undefined)`（`PLAN-172` 调用侧统一走 `promise_then` 自动包裹）。
3. `search_core.at:585, 588-590`：`to_workdir_relative` 在 `is_win=true` 且 `workdir=""` 时未守卫 `workdir.len() > 0`，混合 Windows/POSIX 输入会剥离盘符。
4. `search_core.at:428`：`o_ec.as_int()` 未排除 `TAG_FLOAT`/`TAG_NEG_ZERO`。
5. `search_core.at:496-501`：无 `exec.agent` 时使用 `"."` 并同步续跑。
6. `search_core.at:176, 655, 689`：负数上限静默钳位为 `0`。
7. `search_core.at:739-744`：`spillStore` falsy 检查仅覆盖 `null`/`undefined`/`false`。
8. `search_core.at:131, 327`：`options.tag() == TAG_OBJECT` 对齐现有 `dsh-llm` 惯例。
9. `presentation.at:31-34`：`pr_is_num` 未含 `TAG_NEG_ZERO`（JSON 回放不会产出）。
10. 次要 `run_ripgrep` 错误分支与 `exec.agent === undefined` 未在轨迹探针中直接触发（已由静态核查及上游 Vitest 覆盖）。
