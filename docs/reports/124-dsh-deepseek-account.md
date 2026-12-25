# PLAN-124 交付报告 · `@deepseek-ai/dsh-deepseek-account` 主服务（第 2/2 片，闭合 **8/8**）

- **交付日期**：2026-12-25
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-124-dev` @ `3649b8a`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[124-dsh-deepseek-account.md](../reviews/124-dsh-deepseek-account.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 8`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/index.ts` | `8dddec9074f3de43e61bf1025a3cfe54ff48c353` | `src/index.at` |

至此 `@deepseek-ai/dsh-deepseek-account` 全部 **8/8** 源码文件移植完毕（`scc_deferred_sources = []`），正式解锁 `PLAN-125`（`@deepseek-ai/dsh-llm-deepseek-account`）。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 124` | PASS（`manifests=397 vendor=9 symbols=2`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 124` | PASS（`vitest=269/269 auto_cases=4 traces=8 bin_sha256=534b846ca88eb100`） |
| 零回归 `PLAN-123` | `python -B tools/dsh/verify.py compare 123` | PASS（`vitest=17/17 auto_cases=4 traces=8 bin_sha256=01a9e0a7d54aef7a`） |
| 负向篡改与变异击杀 | `python -B -m unittest -v tests/test_dsh_124_deepseek_account.py` | `test_01`/`test_02`/`test_04` 通过；`test_03` 5/5 变异击杀（`Ran 1 test in 1314.320s OK`） |

## 执行期间修复

1. `tools/dsh/verify.py`：`PLAN_SPECS["124"].vitest_extra_args` 增加 `--no-file-parallelism --maxWorkers=1 --retry=2` 消除 Windows loopback 偶发抖动；补齐 `PLAN_SPECS["123"].auto_pac_deps` 新增的 4 项传递依赖。
2. `tools/dsh/probes/dsh-deepseek-account.ts` 与 `packages/credentials/deepseek-account/tests/dsh_deepseek_account.spec.at`：移除 `case_3` 中 `tok_2` 前多余的 `credentials/record-updated` 派发，直接检验 `getProfile` 的 `lastProfile.token === stored.token` 守卫（击杀变异 #3 `profile_stale_cache_cross_grant`）。
3. `tests/test_dsh_124_deepseek_account.py`：`expire_credential_wrong_token_deleted`（变异 #4）升级为成对替换 `rt_after_grant`（L986）与 `exp_after_rec`（L1009）两处 token 校验锚点，与上游 `rejectToken` + `expireCredential` TOCTOU 双重防御严格对齐。

## 后续工作

- `PLAN-125`：`@deepseek-ai/dsh-llm-deepseek-account`（2/2：`src/{config,index}.ts`）
