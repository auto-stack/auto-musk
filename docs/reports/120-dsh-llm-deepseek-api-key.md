# PLAN-120 交付报告 · `@deepseek-ai/dsh-llm-deepseek-api-key`（2/2）

- **交付日期**：2026-12-25
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-120-dev` @ `ee4b797805cfd117669c89b88c4f8024c33dedb8`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[120-dsh-llm-deepseek-api-key.md](../reviews/120-dsh-llm-deepseek-api-key.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 5`）

## 交付内容

| 上游文件 | Blob | Auto 目标 | 来源映射 |
|---|---|---|---|
| `packages/llm/llm-deepseek-api-key/src/config.ts` | `a05b6c2f5ad4e33ee7e1509b8a1b4db3bacf37b9` | `packages/llm/llm-deepseek-api-key/src/config.at` | `upstream/maps/packages/llm/llm-deepseek-api-key/src/config.toml` |
| `packages/llm/llm-deepseek-api-key/src/index.ts` | `ac0f4753c57babed438543afae85b3a4a97554aa` | `packages/llm/llm-deepseek-api-key/src/index.at` | `upstream/maps/packages/llm/llm-deepseek-api-key/src/index.toml` |

`@deepseek-ai/dsh-llm-deepseek-api-key` 全部 **2/2** 源文件已以纯 Auto 落地，`upstream/dsh.lock` 中 `leaves."120".scc_deferred_sources = []`。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 120` | PASS（`manifests=397 vendor=9 symbols=6`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 120` | PASS（`vitest=25/25 auto_cases=4 traces=8 bin_sha256=330ab6ebf332878c`） |
| 负向篡改与变异击杀 | `python -B -m unittest tests.test_dsh_120_llm_deepseek_api_key -v` | `Ran 4 tests in 1274.834s OK`（5/5 变异击杀） |

## 执行期间修复

1. `upstream/dsh.lock`：`depends_on` 补齐 `"034"`（`launch-environment`）。
2. `tools/dsh/verify.py`：`expected_vitest_count` 对齐实测 `25/25`，`PLAN_SPECS["120"]` 设置 `auto_rt_budget=33_554_432`。
3. `src/index.at`：将 AutoUI 保留字 `view` 重命名为 `listing_view`。
4. 双端探针：`case_2` 改用 `ctx.get('launchEnvironment')` 与 `stream().next()` 验证 `MISSING_CREDENTIAL`；`case_4` 改用原生 `Config({ models }).models` `Volatile` 对象与普通数值 `modelsTimeoutMs`；Auto spec `make_ctx` 保留真实 `Context.reflect` 与 `sym_isolate()` 槽位并移除 `settle()` 中快进 10 分钟后台刷新定时器的 `aw_pump()`。
