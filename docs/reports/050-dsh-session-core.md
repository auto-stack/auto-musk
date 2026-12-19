# PLAN-050 交付报告 · `@deepseek-ai/dsh-session` 底座类型、序列范围、请求头折叠、工具历史、尾修复与分叉种子（第 1/3 片）

- **状态**：已通过独立复审（`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 4`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **分支 / 基线提交**：`plan-050-dev` @ `a710321d4ce4e7b60cda138e602b28a628c5fb2e`
- **关联文档**：[归档计划](../plans/archived/050-dsh-session-core.md) · [独立复审](../reviews/050-dsh-session-core.md) · [主映射](../../upstream/maps/packages/core/session/src/repair.toml)

## 交付清单

- `packages/core/session/pac.at`（0 CRLF，依赖 `cosmokit`、`schemastery`、`cordis`、`dsh_brand`、`util_values`、`dsh_llm`）。
- 7 个纯 Auto 源文件（0 CRLF，共镜像上游 1,123 行）：
  - `known_event_types.at`（blob `466e76bb80845580ae24b2e72cc1bafbea88fc2b`）
  - `types.at`（blob `0cf13c86a0313ba8869f36bb48004e61dc4cb685`）
  - `seq_ranges.at`（blob `fc77fc397e2e32d170cc15fd7f9bdb80484c71ea`）
  - `request_header.at`（blob `326165a1bdbdf5aaae53ed94ea5436ab4064f7c2`）
  - `tool_history.at`（blob `90c28dab06aedda41dbe60cc93481551ca3dc392`）
  - `repair.at`（blob `bb32f01ca06af2c496fa4c68fed287297e1b7fce`）
  - `fork.at`（blob `8d5b2219768ce0a660b461166d50dcb80f3bcff2`）
- `scc_deferred_sources`（3 个文件）：`surface.ts`（`PLAN-051`）、`preparation.ts`、`index.ts`（`PLAN-052`）。
- `packages/core/session/tests/session_core.spec.at`、`tools/dsh/probes/session-core{,-types}.ts`、`upstream/dsh.lock` `[leaves."050"]`、7 份 TOML 映射、`tools/dsh/verify.py` `PLAN_SPECS["050"]`、`tests/test_dsh_050_session_core.py`。

## 验证结果（worktree `a710321` 基线）

| 检查项 | 结果 | 关键证据 |
|---|---|---|
| `check-source 050` | PASS | `commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=20` |
| `compare 050`（基线） | PASS | `vitest=41/41`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=9ce1f765ca20af08`（复审独立重跑 `bin_sha256=aad0475f4193429d`） |
| `tests/test_dsh_050_session_core.py` | PASS | `Ran 3 tests in 1275.214s — OK`（2 负控 + 4 语义变异全过） |
| `compare 048` | PASS | `vitest=139/139`, `auto_cases=4`, `traces=8`, `bin_sha256=5859b1a79c2249ae` |
| `compare 049` | PASS | `vitest=87/87`, `auto_cases=4`, `traces=8`, `bin_sha256=29033bbf34d8a081` |
| `compare 027` | PASS | `vitest=skip(probe)`, `auto_cases=4`, `traces=8`, `bin_sha256=f47034bb83e920ac` |
| `tests/test_dsh_011_verify_contract.py` | PASS | `Ran 4 tests in 275.523s — OK` |
| 纯净度 / LF / `wt-guard.ps1` | PASS | 0 `.rs`、0 `use.rs`、0 `extern "C"`、全部跨包 `use` 仅经 `.index.*`、0 CRLF、`wt-guard: clean` |
