# PLAN-052 交付报告 · `@deepseek-ai/dsh-session` 会话核心、存储服务与入口桶（第 3/3 片，闭合 `10/10`）

- **状态**：已通过独立复审 R2（`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 7`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **分支 / 提交**：`plan-052-dev`（基线 `c8afb7ccd5a17534f987e61b8643a9c492fe8b99`，R2 修复 `a3e5aa7b36a51e513850e776b1f6a549d5702a2a`）
- **关联文档**：[归档计划](../plans/archived/052-dsh-session-index.md) · [独立复审](../reviews/052-dsh-session-index.md) · [index 映射](../../upstream/maps/packages/core/session/src/index.toml) · [preparation 映射](../../upstream/maps/packages/core/session/src/preparation.toml)

## 交付清单

- `packages/core/session/src/preparation.at`（纯 Auto，0 CRLF）：镜像 `packages/core/session/src/preparation.ts`（blob `ee8fe53747671f5fe2661d7c5c2c59a5f0893454`，49 行）。
- `packages/core/session/src/index.at`（纯 Auto，0 CRLF）：镜像 `packages/core/session/src/index.ts`（blob `ea6c337f553c0a5bd0836a47301d59cc16bafa26`，1,555 行），含 `is_absolute_path`、完整桶再导出、2 字段 `SessionCallable`、平行 ID `SurfaceManager`/`ToolHistoryProjection` 注册表（异常安全 put-back）、`ctx_root_id_of`（读取 `ctx.reflect._root_id`）、`Session`、`SessionForkError` 与 `SessionStore`（含按注册顺序拒绝且前置异常返回 rejected `Promise` 的 `flush`）。
- `scc_deferred_sources`：**`[]`**（清零）。
- `packages/core/session/pac.at` 新增 `dep "dsh_scope" { path: "../scope" }`，同步更新 `PLAN_SPECS["050"]`/`["051"]`/`["052"]` `auto_pac_deps`。
- `packages/core/session/tests/session_index.spec.at`、`tools/dsh/probes/session-index{,-types}.ts`、`upstream/dsh.lock` `[leaves."052"]`、`upstream/maps/packages/core/session/src/{preparation,index}.toml`、`tools/dsh/verify.py` `PLAN_SPECS["052"]`、`tests/test_dsh_052_session_index.py`。

## `@deepseek-ai/dsh-session` 整包闭合汇总（`10/10` 源文件）

| Plan | 覆盖源文件 | 上游 Vitest | 状态 |
|---|---|---:|---|
| [PLAN-050](../plans/archived/050-dsh-session-core.md) | `known-event-types`, `types`, `seq-ranges`, `request-header`, `tool-history`, `repair`, `fork`（7/10） | `41/41` | 已完成（`c91a17a`） |
| [PLAN-051](../plans/archived/051-dsh-session-surface.md) | `surface`（1/10） | `75/75` | 已完成（`59d4fb3`） |
| [PLAN-052](../plans/archived/052-dsh-session-index.md) | `preparation`, `index`（2/10） | `475/475` | 已完成（本报告） |
| **合计** | **`10/10` 源文件** | **`591/591`** | **整包闭合** |

## 验证结果

| 检查项 | 结果 | 关键证据 |
|---|---|---|
| `check-source 052`（R2 `a3e5aa7`） | PASS | `commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=12` |
| `compare 052`（基线） | PASS | `vitest=475/475`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=c7eaa6c725ba3528`（复审 R1 `9340f57a3a198a86`） |
| `compare 052`（R2 `a3e5aa7`） | PASS | `vitest=475/475`, `auto_cases=4`, `traces=8`, `bin_sha256=fd4c2f34cfb6da66`（复审 R2 `a025aab669b994e2`） |
| `tests/test_dsh_052_session_index.py`（基线） | PASS | `Ran 3 tests in 1237.340s — OK`（2 负控 + 4 语义变异全过） |
| `compare 050`（跨期回归） | PASS | `vitest=41/41`, `auto_cases=4`, `traces=8`, `bin_sha256=dd024abd373712bd` |
| `compare 051`（跨期回归） | PASS | `vitest=75/75`, `auto_cases=4`, `traces=8`, `bin_sha256=32ad1c01c0627afa` |
| `compare 049`（跨期回归） | PASS | `vitest=87/87`, `auto_cases=4`, `traces=8`, `bin_sha256=6ab3c234f050c1bb` |
| `compare 048`（跨期回归） | PASS | `vitest=139/139`, `auto_cases=4`, `traces=8`, `bin_sha256=afcdf17db524a767` |
| `compare 043`（跨期回归） | PASS | `vitest=60/60`, `auto_cases=4`, `traces=8`, `bin_sha256=bf72f58f97e68a23` |
| `compare 027`（跨期回归） | PASS | `vitest=skip(probe)`, `auto_cases=4`, `traces=8`, `bin_sha256=970b78470a810185` |
| `tests/test_dsh_011_verify_contract.py` | PASS | `Ran 4 tests in 154.749s — OK` |
| 纯净度 / LF / `wt-guard.ps1` | PASS | 0 `.rs`、0 `use.rs`、0 `extern "C"`、`SessionCallable` 2 字段、0 CRLF、`wt-guard: clean` |
