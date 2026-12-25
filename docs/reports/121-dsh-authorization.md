# PLAN-121 交付报告 · `@deepseek-ai/dsh-authorization`（2/2）

- **交付日期**：2026-12-25
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-121-dev` @ `68c8000ac4c60aa790ce9b8146f962c2cefddebd`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[121-dsh-authorization.md](../reviews/121-dsh-authorization.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）

## 交付内容

| 上游文件 | Blob | Auto 目标 | 来源映射 |
|---|---|---|---|
| `packages/credentials/authorization/src/types.ts` | `32e55615c2e9c6a2bbfdaf1d68dc9abc21448c89` | `packages/credentials/authorization/src/types.at` | `upstream/maps/packages/credentials/authorization/src/types.toml` |
| `packages/credentials/authorization/src/index.ts` | `f54e04896ae8ceb5b11ba0478e5eb9d870539866` | `packages/credentials/authorization/src/index.at` | `upstream/maps/packages/credentials/authorization/src/index.toml` |

`@deepseek-ai/dsh-authorization` 全部 **2/2** 源文件已以纯 Auto 落地，`upstream/dsh.lock` 中 `leaves."121".scc_deferred_sources = []`。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 121` | PASS（`manifests=397 vendor=9 symbols=5`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 121` | PASS（`vitest=28/28 auto_cases=4 traces=8 bin_sha256=6b5d70f39d238d97`） |
| 负向篡改与变异击杀 | `python -B -m unittest tests.test_dsh_121_authorization` | `test_01` ok、`test_02` ok、`test_03` ok（5/5 变异击杀）、`test_04` ok |

## 执行期间修复

1. `tools/dsh/probes/dsh-authorization.ts`：`makeHarness()` 改用原生 `new Context()` + `ctx.provide('credentials', ...)`（不再覆盖 `ctx.reflect`）。
2. `tools/dsh/verify.py`：`PLAN_SPECS["121"].auto_pac_deps` 补齐 `dsh_llm` 传递依赖 `util_crypto`。
3. `packages/credentials/authorization/tests/dsh_authorization.spec.at`：`recs.delete_str` 替换为 `recs.set_str(..., JsVal.of_undefined())`。
4. 双端探针 `case_2` `NoCommit` 预置陈旧记录 `sk-stale`，使 `auth_committed_guard_skipped` 变异被真实击杀（5/5 全杀）。

## 后续工作

- `PLAN-122`：`@deepseek-ai/dsh-host-webserver`（2/2）
- `PLAN-123`～`124`：`@deepseek-ai/dsh-deepseek-account`（8/8）
- `PLAN-125`：`@deepseek-ai/dsh-llm-deepseek-account`（2/2）
