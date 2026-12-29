# PLAN-167 独立复审 · `@deepseek-ai/dsh-tool-pwsh`

- **Verdict**: `PASS`（复审轮 2，`blocking_findings: 0`）
- **Reviewed commit**: `550dba9`（`plan-167-dev`，首轮阻断提交 `41c9cd6`）
- **Upstream anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- **Reviewer**: `PLAN-167 Independent Reviewer`（`97659723-1c10-4de6-993b-a811df807837`，只读）

## 首轮阻断问题与修复确认（3/3 已闭环）

1. **`sandbox.mode` 无条件 `.as_str()`**（`packages/shell/tool-pwsh/src/render.at:155-171`、`background.at:72-90`）：已将 `sandbox.mode` 读取移入 `runnerFailed` / `denied` 分支并加 `TAG_STR` 守卫，`{ denied: false }` 缺 `mode` 不再触发 `ObjectMissing`。已由 `rJobUndenied` 回归探针验证。
2. **`present_result` 块类型未守卫**（`packages/shell/tool-pwsh/src/index.at:741-753`）：已增加 `blk.tag() != TAG_OBJECT`、`btype.tag() != TAG_STR || btype.as_str() != "text"` 与 `raw_v.tag() != TAG_STR` 守卫。已由 `prNonText` / `prBadBlock` 回归探针验证。
3. **`process_job` 未捕获同步抛错**（`packages/shell/tool-pwsh/src/background.at:150-196`）：已对 `proc.kill()` 加 `try/catch`（先 await `proc.done` 再通过 `job_kill_err` 转发至 `job_on_err`），并对 `outcome_fn(proc)` 加 `try/catch` 转发至 `job_on_err`。已由 `outThrowRes` / `outThrowHasFailure` 回归探针验证。

## 同步修复的非阻断项（2 项）

- `index.at:819`: `est.set_str("toolSt", st.share())`
- `index.at:1072`: `spillPaths` 同时兼容 `TAG_UNDEF || TAG_NULL`

## 保留非阻断项

1. 若 `proc.kill()` 同步抛错且 `proc.done` 同时 reject，`job_kill_err` 保留 `kill_err`（`kill()` 抛错路径可补独立探针）。
2. 其余 schema/内部字段的 `.as_str()`/`.as_int()`/`.as_bool()` 可按需继续加固。
3. `job_on_err` 与 `logger.warn` 对非 Error 原始值的字符串化与 `String(error)` 有细微差异；`view.detail` 兜底 `Error` 未附带 stack。
4. `tp_json_num_or_val` 字符串转义/对象序列化与冗余辅助函数 `tp_cp_utf8_len`、`tp_char_count` 留待后续清理。

## 验证摘要

- `check-source 167`: PASS（`manifests=397 vendor=9 symbols=14`）。
- `compare 167`: PASS（`vitest=111/111 auto_cases=3 traces=6 bin_sha256=51030d66982bf55b`）。
- `tests.test_dsh_167_tool_pwsh`: **`4/4 OK`**（`1734.435s`，5/5 变异全部被 `"TS vs Auto divergence"` 击杀）。
- 纯洁性：零 `.rs`、零 CRLF、零 `use.rs`/`extern "C"`/`prop_own_value`/`str_to_utf16`。
