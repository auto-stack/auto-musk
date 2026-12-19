# PLAN-051 交付报告 · `@deepseek-ai/dsh-session` Surface 层视图、事件元数据校验、投影与增量管理器（第 2/3 片）

- **状态**：已通过独立复审（`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 5`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **分支 / 基线提交**：`plan-051-dev` @ `18553710642fd431d90d86333204e296cf824d35`
- **关联文档**：[归档计划](../plans/archived/051-dsh-session-surface.md) · [独立复审](../reviews/051-dsh-session-surface.md) · [符号映射](../../upstream/maps/packages/core/session/src/surface.toml)

## 交付清单

- `packages/core/session/src/surface.at`（纯 Auto，0 CRLF）：镜像 `packages/core/session/src/surface.ts`（blob `7a13bc1d7c1c87bae96a52ed7b160f8d6a635e3c`，758 行）。
- `scc_deferred_sources`（2 个文件）：`preparation.ts`、`index.ts`（`PLAN-052`）。
- `packages/core/session/tests/session_surface.spec.at`（2 字段 `OffloadProjCb`）、`tools/dsh/probes/session-surface{,-types}.ts`、`upstream/dsh.lock` `[leaves."051"]`、`upstream/maps/packages/core/session/src/surface.toml`、`tools/dsh/verify.py` `PLAN_SPECS["051"]`、`tests/test_dsh_051_session_surface.py`。

## 验证结果（worktree `1855371` 基线）

| 检查项 | 结果 | 关键证据 |
|---|---|---|
| `check-source 051` | PASS | `commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=14` |
| `compare 051`（基线） | PASS | `vitest=75/75`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=e5439d8bb40f6bdf`（复审独立重跑 `bin_sha256=6fb4be668d72d83b`） |
| `tests/test_dsh_051_session_surface.py` | PASS | `Ran 3 tests in 1193.262s — OK`（2 负控 + 4 语义变异全过） |
| `compare 050` | PASS | `vitest=41/41`, `auto_cases=4`, `traces=8`, `bin_sha256=87428fa34f4b9a7e` |
| `compare 049` | PASS | `vitest=87/87`, `auto_cases=4`, `traces=8`, `bin_sha256=b03ecb695b6f9a0b` |
| `compare 048` | PASS | `vitest=139/139`, `auto_cases=4`, `traces=8`, `bin_sha256=32adc2fb9315aca8` |
| `compare 027` | PASS | `vitest=skip(probe)`, `auto_cases=4`, `traces=8`, `bin_sha256=395b1d2fba56c0c2` |
| `tests/test_dsh_011_verify_contract.py` | PASS | `Ran 4 tests in 229.745s — OK` |
| 纯净度 / LF / `wt-guard.ps1` | PASS | 0 `.rs`、0 `use.rs`、0 `extern "C"`、`OffloadProjCb` 2 字段、全部跨包 `use` 仅经 `.index.*`、0 CRLF、`wt-guard: clean` |
