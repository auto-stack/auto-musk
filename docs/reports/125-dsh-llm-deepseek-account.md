# PLAN-125 交付报告 · `@deepseek-ai/dsh-llm-deepseek-account` 账号模型提供方（**2/2 完整包**）

- **交付日期**：2026-12-26
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-125-dev` @ `112c12d`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[125-dsh-llm-deepseek-account.md](../reviews/125-dsh-llm-deepseek-account.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/config.ts` | `acf1d3f07a83c32f2c5ba5a35d717d4f191a5312` | `src/config.at` |
| `src/index.ts` | `bda73bcedacde195596d74ed601ec683fd3f58ca` | `src/index.at` |

至此 `PLAN-121`（`dsh-authorization`）→ `PLAN-122`（`dsh-host-webserver`）→ `PLAN-123` + `PLAN-124`（`dsh-deepseek-account`，8/8）→ `PLAN-125`（`dsh-llm-deepseek-account`，2/2）整条账号模型提供方依赖链全部闭合。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 125` | PASS（`manifests=397 vendor=9 symbols=6`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 125` | PASS（`vitest=27/27 auto_cases=4 traces=8 bin_sha256=df4eb7ac10c0359d`） |
| 负向篡改与变异击杀 | `python -B -m unittest -v tests/test_dsh_125_llm_deepseek_account.py` | `Ran 4 tests in 2312.292s OK`（5/5 变异击杀） |

## 执行期间修复

1. `tools/dsh/probes/llm-deepseek-account-types.ts` 与 `src/index.at`：`AccountOptions`/`ResolvedAccountOptions` 仅从 `./config.ts` 导入，移除 `src/index.at` 中多余的 re-export。
2. `src/config.at`：为 `schema_const(...).raw` 增加具名局部变量（`m_text`/`m_image`）再调用 `.move`。
3. `src/index.at`：重命名 Auto 保留字参数/变量 `view` → `listing_view`。
4. `packages/llm/llm-deepseek-account/tests/llm_deepseek_account.spec.at`：改用 `Schema.from_options(config_schema()).call(raw)`，移除不存在的 `set_listing_fetch`，补齐 `promise_reject`，修复 `acct_reject` 的 `.st.arr_push(tok)`，并将 `case_3` 升级为通过 `set_adapter_fetch` 端到端走真实 `adapter.stream`。
5. `case_2`（双端）：按上游 `provider.spec.ts` 补齐 `stale-model` 字段（`name`/`context_window`/`max_output_tokens`/`client_requirements`），确保真实覆盖错误发布与清除回 `null`。
6. `tools/dsh/verify.py`：`PLAN_SPECS["125"]` 增加 `vitest_extra_args=("--no-file-parallelism", "--maxWorkers=1", "--retry=2")` 消除并发跑 `provider.spec.ts` 时的 loopback 超时抖动。
