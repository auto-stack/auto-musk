# PLAN-195 交付报告 — `@deepseek-ai/dsh-tool-bash`（3/3 完整闭合）

- **实现提交**: `b8e136f`
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/shell/tool-bash/src/{render,background,index}.at`（3/3 闭合，`packages/shell/*` 100%）
- **复审结论**: `VERDICT: PASS`（[195-dsh-tool-bash.md](../reviews/195-dsh-tool-bash.md)）

## 关键实现
- `src/render.at`：镜像 `renderResult`、`renderPromoted`、`renderJobRead`，并重导出 `dsh_shell.index.parse_exit_status`。
- `src/background.at`：镜像 `ProcessJobHooks`、`processOutcome`、`processSources`、`ringDelta`、`processJob`。
- `src/index.at`：镜像 `name`、`inject_services`、`Config`/`config_schema`、`apply`、`tb_validate_args`（在 `standingPolicy` 解析后执行，支持 `sandbox_permissions === effectiveMode` 跳过与省略 `sandbox_permissions` 时的空白 `justification` 归一化）、`tb_description`（`DSH_ENV_PREFIX`、`${VAR:?}`）、`tb_resolve_workdir`（`${sessionCwd}${sep}${modelWorkdir}`）、前台/后台/提升/准备超时/拒绝回退及 `jobs` 服务动态注入切换。
- 上游 `vitest.config.ts` 将 `packages/shell/tool-bash` 列入 `windowsUnsupportedPackages`，Windows 下 `verify.py` 跳过 Vitest，改由 Auto/TS 双端探针与 5/5 变异测试验证。

## 验证收据
- `check-source 195`: `PASS` (`manifests=397 vendor=9 symbols=14`)
- `compare 195`: `PASS` (`vitest=skip(probe) auto_cases=3 traces=6 bin_sha256=5b71d55be93ec0fe`)
- `python -B -m unittest tests.test_dsh_195_tool_bash -v`: `4/4 OK`（`1435.154s`，含 5/5 变异击杀）
  - `skip_empty_command_check`: killed
  - `skip_same_effective_mode_guard`: killed
  - `skip_bg_disabled_reject`: killed
  - `skip_prep_timeout_branch`: killed
  - `skip_stderr_header`: killed
