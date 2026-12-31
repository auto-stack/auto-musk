# PLAN-195 独立复审 — `@deepseek-ai/dsh-tool-bash`

- **复审对象**: `b8e136fc909ea66cd6bdd1826675fdb4bb4393e7` (`plan-195-dev`)
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`D:/github/deepseek-harness`)
- **复审方式**: 独立只读 `research` 子代理核验

## 核验结果
1. **源映射与 Blob SHA**: `upstream/dsh.lock` 与 `upstream/maps/packages/shell/tool-bash/src/{render,background,index}.toml` 中的 6 个上游 blob SHA 与锚点完全一致。`src/` 恰好包含 3 个文件（`scc_deferred_sources = []`）。
2. **`render.at` vs `render.ts`**: `streamText`、`renderResult`、`renderPromoted`、`renderJobRead`（含 `\u{2014}`）及 `pub use dsh_shell.index.parse_exit_status` 完全对齐。
3. **`background.at` vs `background.ts`**: `ProcessJobHooks`、`processOutcome`、`processSources`、`ringDelta`、`processJob` 完全对齐。
4. **`index.at` vs `index.ts`**: `name`、`inject_services`、`Config`/`config_schema`、`apply`、`tb_validate_args`（含 `effectiveMode` 跳过与空白 `justification` 归一化）、`tb_description`（`DSH_ENV_PREFIX`、`${VAR:?}`）、`tb_resolve_workdir`、`tb_canonical_result`、`tb_launch_failure`、`present_call`/`present_result`、`execute` 及动态 `jobs` 注入/卸载切换全部对齐。
5. **变异与探针**: 5/5 变异锚点唯一（`count=1`）并均由探针实际覆盖击杀；`tests/test_dsh_195_tool_bash.py` `4/4 OK`。
6. **隔离与规范**: `[leaves."195"]` 与 `PLAN_SPECS["195"]` 均严格位于 `"194"` 与 `"201"` 之间；零改动 Desktop 归属包；无 CRLF、无禁用 token、无未守卫 `.as_*()`、无保留字冲突。

## 非阻塞备注
- `background.at:179`: `kill_failed` 时 `job_kill_err` 优先于 `process.done` 的拒绝；上游 `try { process.kill() } finally { await process.done }` 会让 `done` 的拒绝覆盖。
- `render.at:95,153`: `r_int_or` 对非整数 `TAG_FLOAT` 的 `timeoutMs` 回退为 `0`。
- `background.at:216-221` 与 `index.at:852-856`: 非字符串且无字符串 `message` 的异常值格式化为 `""` 而非 JS `String(err)`。

## 结论
`VERDICT: PASS`（0 阻塞项）
