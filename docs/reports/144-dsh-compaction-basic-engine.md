# PLAN-144 交付报告 · `@deepseek-ai/dsh-compaction-basic` 引擎与区域事务（第 2/2 片，**5/5 完成，闭合 `packages/compaction/` 5/5**）

- **交付日期**：2026-12-27
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-144-dev` @ `a8bd683`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[144-dsh-compaction-basic-engine.md](../reviews/144-dsh-compaction-basic-engine.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 5`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/region.ts` | `7b3d77d299881fa47b8dfdab7fae0a92cd7d462c` | `src/region.at` |
| `src/index.ts` | `096fa72fe46a1a715a3a34a2a109b4dc379de42b` | `src/index.at` |

> 与 `PLAN-143`（`types.ts`、`config.ts`、`summarizer.ts`）共同完成 `@deepseek-ai/dsh-compaction-basic` **5/5**（`scc_deferred_sources = []`），并正式闭合 **`packages/compaction/` 5/5**。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 144` | PASS（`manifests=397 vendor=9 symbols=8`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 144` | PASS（`vitest=169/169 auto_cases=5 traces=10 bin_sha256=1112c574724e22d3`） |
| 完整单测 + 变异击杀 | `python -B -m unittest -v tests/test_dsh_144_compaction_basic.py` | `Ran 4 tests in 1751.198s OK`（5/5 变异击杀） |

## 执行期间修复

1. `upstream/dsh.lock`：`scc_shared_targets` 置为 `[]`（避免把 `PLAN-143` 使用 `dsh_llm.index` 的 3 个文件误纳入 `dsh_compaction.index` 检查）。
2. `tools/dsh/verify.py`：`PLAN_SPECS["144"]` 覆盖全部 5 个上游 Vitest 文件，精确测试数为 `169`（保持 `PLAN_SPECS["143"]` 为 `122`）。
3. 探针修复：`region.ts` 导入改为 `./rc/packages/compaction/compaction-basic/src/region.ts`；`assistant/message` 夹具补充 `{ message: { role, content } }`；`case4` `estimate` 调为 `5` 以满足收缩判断；补充 `ALL_SPEC_PASS|5` 标记；`dsh_compaction_basic.spec.at` 使用 `proxy_set(ctx, "logger", ...)` 并同步 `sess.seq`。
4. Auto 签名与所有权修复：`session_seq(JsVal.of_int(seq))`、`tool_pairing_balanced_{before,after}` 传入 `int`、`error_chain` 返回 `Str` 包装 `JsVal.of_str`、`assert_never` 第二参数传入 `JsVal.of_str(...)`、`index.at` 中 `cfg.share()` 修复 `use-after-move`。
