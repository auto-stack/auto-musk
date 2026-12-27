# PLAN-146 交付报告 · `@deepseek-ai/dsh-spill-policy` 工具结果 token 预算与溢出策略（**4/4 完整包**）

- **交付日期**：2026-12-27
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-146-dev` @ `9215878`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[146-dsh-spill-policy.md](../reviews/146-dsh-spill-policy.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/types.ts` | `3046e3efe5a270c37443d636a62138c906c9c962` | `src/types.at` |
| `src/notice.ts` | `1664a44018cb8b8b7d99099f5f0fe33d54fbf519` | `src/notice.at` |
| `src/retention.ts` | `eb9768ed30628a454b5fcb79776ff3adac754c3c` | `src/retention.at` |
| `src/index.ts` | `faa60400df555be494d1eae0ea1bbcf6fb22c71a` | `src/index.at` |

> 至此 `packages/spill/` 已完成 **2/3**（`PLAN-093` `dsh-spill`、`PLAN-146` `dsh-spill-policy`），仅剩 `PLAN-147` `dsh-spill-local`。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 146` | PASS（`manifests=397 vendor=9 symbols=8`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 146` | PASS（`vitest=54/54 auto_cases=5 traces=10 bin_sha256=a587a317565aec7c`） |
| 常规单测（`01`/`02`/`04`） | `python -B -m unittest tests/test_dsh_146_spill_policy.py -v` | `test_01`/`test_02`/`test_04` OK（`952.620s`） |
| 5 项变异击杀（`03`） | `python -B -m unittest tests.test_dsh_146_spill_policy.Plan146SpillPolicyTest.test_03_mutations_killed -v` | `Ran 1 test in 988.508s OK`（`max_workers=1`，5/5 以 `"TS vs Auto divergence"` 击杀） |

## 执行期间修复

1. `upstream/dsh.lock`：`[leaves."146"].depends_on` 补齐 `"098"`（`packages/llm/token-meter/src/estimate.ts` 所属叶节点）。
2. `tools/dsh/verify.py`：记录精确上游 Vitest 总数 `54`。
3. `tools/dsh/probes/dsh-spill-policy.ts` 与 `packages/spill/spill-policy/tests/dsh_spill_policy.spec.at`：`spillStore`、`attachments`、`fs`、`llm` 改为 `ctx.provide(...)` 注册；计价回调 `price_simple`/`price_big_img` 改为 `str_to_utf16(...).len()` 与 JS UTF-16 `.length` 一致；`JsVal.of_f64` 修正为 `JsVal.of_float`。
4. `packages/spill/spill-policy/src/retention.at`：将 `>>` / `<<` 位移替换为与 `output-retention` 一致的整数乘除（`/ 64`、`/ 4096`、`/ 262144`、`* 1024`）。
5. `tests/test_dsh_146_spill_policy.py`：`test_03_mutations_killed` 改为 `max_workers=1` 顺序运行，避免并发 Vitest PTC 子进程波动。
