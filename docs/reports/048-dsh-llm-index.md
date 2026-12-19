# PLAN-048 交付报告 · `@deepseek-ai/dsh-llm` 服务注册、拓扑路由与入口桶（第 3/3 片，13/13 收官）

- **状态**：已通过独立复审（`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 6`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **分支 / 基线提交**：`plan-048-dev` @ `dfecef7`
- **关联文档**：[归档计划](../plans/archived/048-dsh-llm-index.md) · [独立复审](../reviews/048-dsh-llm-index.md) · [符号映射](../../upstream/maps/packages/llm/llm/src/index.toml)

## 交付清单

- `packages/llm/llm/pac.at`：新增 `dep "dsh_typert_protocol" { path: "../../typert/protocol" }`（同步更新 `PLAN_SPECS["046"]`、`["047"]`、`["048"]` 的 `auto_pac_deps`）。
- `packages/llm/llm/src/index.at`（纯 Auto，0 CRLF，2 字段 `LlmCallable`）：镜像 `packages/llm/llm/src/index.ts`（blob `2f4299d8cdd5885e0d1610272958121af87787bb`，1237 行），闭合 `@deepseek-ai/dsh-llm` 全部 `13/13` 源文件（`scc_deferred_sources = []`）。
- `packages/llm/llm/tests/llm_index.spec.at`（0 CRLF）、`tools/dsh/probes/llm-index{,-types}.ts`。
- `upstream/dsh.lock` `[leaves."048"]`、`upstream/maps/packages/llm/llm/src/index.toml`、`tools/dsh/verify.py` `PLAN_SPECS["048"]`（0 CRLF）。
- `tests/test_dsh_048_llm_index.py`（2 项源锁/桶越权负控 + 4 项语义变异负控）。

## 验证结果（worktree `dfecef7` 基线）

| 检查项 | 结果 | 关键证据 |
|---|---|---|
| `check-source 048` | PASS | `commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=16`, `scc_deferred_sources=[]` |
| `compare 048` | PASS | `vitest=139/139`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=ba3b9fda9dbab5d4` |
| `tests/test_dsh_048_llm_index.py` | PASS | `test_02` OK、`test_03`（4/4 变异均失败）OK；补齐 `index.toml` `[package_imports]` 后 `test_01` OK（`100.707s`） |
| `compare 046` | PASS | `vitest=50/50`, `auto_cases=4`, `traces=8`, `bin_sha256=f397e1fa56d67032` |
| `compare 047` | PASS | `vitest=112/112`, `auto_cases=4`, `traces=8`, `bin_sha256=1108dfa9549d169e` |
| `compare 044` | PASS | `vitest=37/37`, `auto_cases=4`, `traces=8`, `bin_sha256=ec93450039642efb` |
| `compare 027` | PASS | `vitest=skip(probe)`, `auto_cases=4`, `traces=8`, `bin_sha256=0d6704c9e25aa4f8` |
| `tests/test_dsh_011_verify_contract.py` | PASS | `Ran 4 tests in 209.758s — OK` |
| 纯净度 / LF / `wt-guard.ps1` | PASS | 0 `.rs`、0 `use.rs`、0 `extern "C"`、`LlmCallable` 2 字段、0 CRLF、`wt-guard: clean` |

## `@deepseek-ai/dsh-llm` 全包累计签收（13/13）

- `PLAN-046`（8/13）：`50/50` Vitest
- `PLAN-047`（4/13）：`112/112` Vitest
- `PLAN-048`（1/13）：`139/139` Vitest
- 合计：**`13/13` 源文件、`301/301` Vitest 通过、`0` 跳过、`0` `.rs` / FFI**。
