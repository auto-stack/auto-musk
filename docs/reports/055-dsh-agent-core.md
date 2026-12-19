# PLAN-055 交付报告 · `@deepseek-ai/dsh-agent` 类型、消费统计、归档准入、派发器、边界投影与模型选择（第 1/2 片）

- **状态**：已通过独立复审（`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 6`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **分支 / 基线提交**：`plan-055-dev` @ `8e43e4b`
- **关联文档**：[归档计划](../plans/archived/055-dsh-agent-core.md) · [独立复审](../reviews/055-dsh-agent-core.md) · [model-selection 映射](../../upstream/maps/packages/core/agent/src/model-selection.toml) · [dispatch 映射](../../upstream/maps/packages/core/agent/src/dispatch.toml) · [consumed-work 映射](../../upstream/maps/packages/core/agent/src/consumed-work.toml) · [archive-admission 映射](../../upstream/maps/packages/core/agent/src/archive-admission.toml) · [projection 映射](../../upstream/maps/packages/core/agent/src/projection.toml)

## 交付清单

- `packages/core/agent/pac.at`（依赖 `cosmokit`、`cordis`、`dsh_brand`、`dsh_scope`、`dsh_llm`、`dsh_session`）。
- `packages/core/agent/src/{types,runtime_types,archive_admission,consumed_work,dispatch,projection,model_selection}.at`（纯 Auto，0 CRLF，7/8 源文件；`index.ts` 推迟至 `PLAN-056`）。
- `packages/core/agent/tests/agent_core.spec.at`、`tools/dsh/probes/agent-core{,-types}.ts`、`upstream/dsh.lock` `[leaves."055"]`、`upstream/maps/packages/core/agent/src/*.toml`（7 份）、`tools/dsh/verify.py` `PLAN_SPECS["055"]`、`tests/test_dsh_055_agent_core.py`。

## 验证结果（worktree `8e43e4b` 基线）

| 检查项 | 结果 | 关键证据 |
|---|---|---|
| `check-source 055` | PASS | `commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=30`, `scc_deferred_sources=["packages/core/agent/src/index.ts"]` |
| `compare 055` | PASS | `vitest=22/22`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=4eceb169cde0fb69`（复审独立重跑 `cdc30bab7a3c938a`） |
| `tests/test_dsh_055_agent_core.py` | PASS | `Ran 3 tests in 1081.038s — OK`（2 负控 + 4 语义变异全过） |
| `compare 054`（跨期回归） | PASS | `vitest=18/18`, `auto_cases=4`, `traces=8`, `bin_sha256=57368278efda517d` |
| `compare 053`（跨期回归） | PASS | `vitest=81/81`, `auto_cases=4`, `traces=8`, `bin_sha256=9127cd3b009ab31c` |
| `compare 052`（跨期回归） | PASS | `vitest=475/475`, `auto_cases=4`, `traces=8`, `bin_sha256=38e98fdf7d81d55e` |
| `compare 049`（跨期回归） | PASS | `vitest=87/87`, `auto_cases=4`, `traces=8`, `bin_sha256=c037fa1056188efe` |
| `compare 048`（跨期回归） | PASS | `vitest=139/139`, `auto_cases=4`, `traces=8`, `bin_sha256=750f2476a6f52e9c` |
| `compare 027`（跨期回归） | PASS | `vitest=skip(probe)`, `auto_cases=4`, `traces=8`, `bin_sha256=6f63fc57910bbd23` |
| `tests/test_dsh_011_verify_contract.py` | PASS | `Ran 4 tests in 148.606s — OK` |
| 纯净度 / LF / `wt-guard.ps1` | PASS | 0 `.rs`、0 `use.rs`、0 `extern "C"`、5 个 `JsCallable` 均 2 字段、精确 `TAG_*` 常量、0 CRLF、`wt-guard: clean` |
