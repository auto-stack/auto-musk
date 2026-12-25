# PLAN-123 交付报告 · `@deepseek-ai/dsh-deepseek-account` 核心模块（第 1/2 片，7/8）

- **交付日期**：2026-12-25
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-123-dev` @ `a13deaf`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[123-dsh-deepseek-account-core.md](../reviews/123-dsh-deepseek-account-core.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/types.ts` | `5ccd36303bfe80df81680989818895e627d27189` | `src/types.at` |
| `src/client-metadata.ts` | `76583ca318176a5320dd6825986adf646a5f095f` | `src/client_metadata.at` |
| `src/protocol.ts` | `b7a6a234a6a5838c7f935cf2e69d796a33dccd28` | `src/protocol.at` |
| `src/details.ts` | `e1dc0dec3f390dc0404c713f8108a4ee4afcd336` | `src/details.at` |
| `src/notifications.ts` | `c998137248c4c8eaf12ee2598a2af363d7395d15` | `src/notifications.at` |
| `src/account-tasks.ts` | `6325571dd54ded6b430e5ec4420b0635012832de` | `src/account_tasks.at` |
| `src/logout.ts` | `7c165d3be637edc28db14bcb5baf9e95beb4741a` | `src/logout.at` |

仅 `src/index.ts`（821 行）保留于 `scc_deferred_sources`，由 `PLAN-124` 闭合 **8/8**。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 123` | PASS（`manifests=397 vendor=9 symbols=27`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 123` | PASS（`vitest=17/17 auto_cases=4 traces=8 bin_sha256=6122f54ae4e68679`） |
| 负向篡改与变异击杀 | `python -B -m unittest -v tests/test_dsh_123_deepseek_account_core.py` | `Ran 4 tests in 1073.196s OK`（5/5 变异击杀） |

## 执行期间修复

1. `tools/dsh/verify.py`：`tsconfig_expected_path` 修正为 `./packages/credentials/deepseek-account/src/index.ts`，`expected_vitest_count`/`expected_vitest_total_count` 对齐 `17`。
2. `tools/dsh/probes/dsh-deepseek-account-core.ts`：`case_4` 周围增加 `keepAlive` 定时器避免 `setTimeout(..., { ref: false })` 导致 Node 提前退出；移除 `case_2` 过早的 `ctrl.close()` 使双端均验证超限流取消。
3. `src/{client_metadata,protocol,notifications,logout,details}.at` 与 spec：修复 `create_abort_controller()` 返回值、补齐 `List.push`/`List.set` `.move` 与 owned `A2xStr` clone、`.as_float()` → `.as_f64()`、`0.to(f64)` 与 `MAX_POLL_AFTER_MS.to(f64) / 1000.to(f64)`、添加 `pr_str_gt` 码点比较、`details.at` 改用 `promise_reject(err)` 穿透 `AccountUnauthorizedError`。

## 后续工作

- `PLAN-124`：`@deepseek-ai/dsh-deepseek-account` `src/index.ts`（闭合 8/8）
- `PLAN-125`：`@deepseek-ai/dsh-llm-deepseek-account`（2/2）
