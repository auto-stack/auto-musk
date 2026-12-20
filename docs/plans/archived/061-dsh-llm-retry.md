# PLAN-061 · `@deepseek-ai/dsh-llm-retry` 提供商路由的模型请求重试策略（整包闭合 3/3）

- **状态**：已完成（2026-12-20，独立复审 R2 `VERDICT: PASS`，`blocking_findings: 0`；[交付报告](../../reports/061-dsh-llm-retry.md) · [复审报告](../../reviews/061-dsh-llm-retry.md)）
- **包名**：`@deepseek-ai/dsh-llm-retry`（闭合 `3/3` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-034`, `PLAN-036`, `PLAN-043`, `PLAN-046`, `PLAN-047`, `PLAN-048`, `PLAN-052`, `PLAN-053`, `PLAN-055`, `PLAN-056`, `PLAN-059`, `PLAN-060`
- **worktree / 分支**：`D:/autostack/.wt/musk-061/auto-musk` / `plan-061-dev`

## 目标源文件

1. `packages/llm/llm-retry/src/brand.ts`（13L，blob `41682cc9d11993541dee0731fc63dc10d673bbfd`）→ `packages/llm/llm-retry/src/brand.at`
2. `packages/llm/llm-retry/src/types.ts`（48L，blob `e78026cbeb9fa51e434ccb74ec0be204e1f068bc`）→ `packages/llm/llm-retry/src/types.at`
3. `packages/llm/llm-retry/src/index.ts`（257L，blob `45fa11c5d4d3091340b9f181767b73757a79b069`）→ `packages/llm/llm-retry/src/index.at`

上游包清单：`packages/llm/llm-retry/package.json`（blob `a4abc5eda595d4be422be9c575a58ce09db097e7`）。

## 冻结上游规格（Vitest，5 份 `.spec.ts`）

- 主规格：`packages/llm/llm-retry/tests/retry.spec.ts`（blob `b3c563fb3f2cc07bb0c5a8483e22ac67780e4d66`）
- 附加规格（4 份）：`initialization.spec.ts`, `loader-composition.spec.ts`, `persistence.spec.ts`, `transport-recovery.spec.ts`
- 说明：实测 `vitest-report.json` 精确固定 `expected_vitest_count=46` / `pending=0` / `total=46`（`initialization` 4、`loader-composition` 1、`persistence` 1、`retry` 32、`transport-recovery` 8）。

## 验收门槛

1. [x] `python -B tools/dsh/verify.py check-source 061 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（`manifests=397 vendor=9 symbols=7`），`scc_deferred_sources == []`。
2. [x] `python -B tools/dsh/verify.py compare 061 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（r7：`vitest=46/46`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=804e61721b031ca1`，运行时 `ts_resolved_imports` 命中 `brand.ts`、`index.ts`，纯类型 `types.ts` 由 `type_probe` 覆盖）。
3. [x] `python -B -m unittest tests/test_dsh_061_llm_retry.py -v` 全绿（`Ran 3 tests in 1155.916s — OK`，含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. [x] 跨期回归（`060`, `059`, `056`, `053`, `052`, `048`, `036`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 R2 `VERDICT: PASS`（`blocking_findings: 0`）后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用 `vendor/cosmokit/src/misc.at` 精确 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `cancellableDelay` 基于 `dsh_timeout.index.deadline` 实现可取消等待；`delayMs <= 0` 通过 microtask 解析 `!signal.aborted`。
- `apply(ctx, config, internals)` 注册 `llmRetry` 投影与 `agent/request-error` 监听器，并在 `ctx.effect` 中返回清理回调（注册时不立即触发 dispose），确保插件卸载时先摘除监听、abort `lifetime` 并等待所有活跃恢复任务结算。
