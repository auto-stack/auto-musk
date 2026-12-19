# PLAN-058 交付报告 · `@deepseek-ai/dsh-tools` 批处理调度、执行管线、服务注册表与入口桶（第 2/2 片）

- **状态**：已通过独立复审（`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 5`）
- **包闭合**：`@deepseek-ai/dsh-tools` `10/10` 源文件全部闭合（`scc_deferred_sources = []`），合计 Vitest `244/244`（`PLAN-057` `36/36` + `PLAN-058` `208/208`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **分支 / 基线提交**：`plan-058-dev` @ `19848f2`（基于 `main` @ `2a7e244`）
- **关联文档**：[归档计划](../plans/archived/058-dsh-tools-index.md) · [独立复审](../reviews/058-dsh-tools-index.md) · [batch 映射](../../upstream/maps/packages/core/tools/src/batch.toml) · [pipeline 映射](../../upstream/maps/packages/core/tools/src/pipeline.toml) · [index 映射](../../upstream/maps/packages/core/tools/src/index.toml)

## 交付清单

- `packages/core/tools/pac.at`：新增 `dsh_timeout`（`../../util/timeout`）与 `dsh_scope`（`../scope`）依赖。
- `packages/core/tools/src/contracts.at`：新增私有符号品牌 `k_tool_output_error()` 与 `is_tool_output_error(err JsVal) bool`。
- `packages/core/tools/src/{batch,pipeline,index}.at`（纯 Auto，0 CRLF，闭合 `10/10` 源文件）。
- `packages/core/tools/tests/tools_index.spec.at`、`tools/dsh/probes/tools-index{,-types}.ts`、`upstream/dsh.lock` `[leaves."058"]`、`upstream/maps/packages/core/tools/src/{batch,pipeline,index}.toml`、`tests/test_dsh_058_tools_index.py`。
- `tools/dsh/verify.py`：新增 `PLAN_SPECS["058"]`（精确固定 `expected_vitest_count=208`），并在 `PLAN_SPECS["057"].auto_pac_deps` 补齐 1 行 `("dsh_scope", "packages/core/scope")` 以匹配 `packages/core/tools/pac.at` 新增依赖。

## 验证结果（worktree `19848f2` 基线）

| 检查项 | 结果 | 关键证据 |
|---|---|---|
| `check-source 058` | PASS | `commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=9`, `scc_deferred_sources=[]` |
| `compare 058` | PASS | `vitest=208/208`（`tools=154`, `scoped=28`, `activation=10`, `execution-mode=10`, `properties=6`）, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=391e559ec9568bfb` |
| `tests/test_dsh_058_tools_index.py` | PASS | `Ran 3 tests in 2129.470s — OK`（2 负控 + 4 语义变异全过） |
| `compare 057`（跨期回归） | PASS | `vitest=36/36`, `auto_cases=4`, `traces=8`, `bin_sha256=108b70f59e26136b` |
| `tests/test_dsh_057_tools_schema.py` | PASS | `Ran 3 tests in 2274.419s — OK` |
| `compare 056`（跨期回归） | PASS | `vitest=28/28`, `auto_cases=4`, `traces=8`, `bin_sha256=9d81b3b81f1296e9` |
| `compare 055`（跨期回归） | PASS | `vitest=22/22`, `auto_cases=4`, `traces=8`, `bin_sha256=50d75b96472edf35` |
| `compare 049`（跨期回归） | PASS | `vitest=87/87`, `auto_cases=4`, `traces=8`, `bin_sha256=2ad493a82934983a` |
| `compare 052`（跨期回归） | PASS | `vitest=475/475`, `auto_cases=4`, `traces=8`, `bin_sha256=5cddbe4219370e20` |
| `compare 043`（跨期回归） | PASS | `vitest=60/60`, `auto_cases=4`, `traces=8`, `bin_sha256=69c4e9c1696a5de9` |
| `compare 027`（跨期回归） | PASS | `vitest=skip(probe)`, `auto_cases=4`, `traces=8`, `bin_sha256=18783788d1733234` |
| `tests/test_dsh_011_verify_contract.py` | PASS | `Ran 4 tests in 314.915s — OK` |
| 纯净度 / LF / `wt-guard.ps1` | PASS | 0 `.rs`、0 `use.rs`、0 `extern "C"`、`BatchCb`/`PipelineCb`/`ToolsCb` 均 2 字段、精确 `TAG_*` 常量、0 CRLF、`wt-guard: clean` |
