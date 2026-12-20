# PLAN-064 · `@deepseek-ai/dsh-session-checkpoint-policy` 语义持久化检查点策略（整包闭合 1/1）

- **状态**：已完成（[交付报告](../reports/064-dsh-session-checkpoint-policy.md) · [复审](../reviews/064-dsh-session-checkpoint-policy.md)）
- **包名**：`@deepseek-ai/dsh-session-checkpoint-policy`（闭合 `1/1` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-036`, `PLAN-043`, `PLAN-048`, `PLAN-052`, `PLAN-054`, `PLAN-056`, `PLAN-058`
- **worktree / 分支**：`D:/autostack/.wt/musk-064/auto-musk` / `plan-064-dev`

## 目标源文件

1. `packages/session/session-checkpoint-policy/src/index.ts`（83L，blob `0fc456eb08853b9fe54d0bf9ca3a26c05b4413cf`）→ `packages/session/session-checkpoint-policy/src/index.at`

上游包清单：`packages/session/session-checkpoint-policy/package.json`（blob `3498dedea6b3416151c4f710ee618c6610ad941f`）。

## 冻结上游规格（Vitest，1 份 `.spec.ts`）

- 主规格：`packages/session/session-checkpoint-policy/tests/session-checkpoint-policy.spec.ts`（blob `32efe5699ad38e109320e97e2d5461b9971caf3d`）
- 注：`tests/crash-recovery.e2e.ts` 为进程崩溃恢复 e2e 测试，按约定排除。
- 说明：以首次 `vitest-report.json` 实际统计精确固定 `expected_vitest_count` / `pending` / `total`。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 064 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 064 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖 `packages/session/session-checkpoint-policy/src/index.ts`）。
3. `python -B -m unittest tests/test_dsh_064_session_checkpoint_policy.py -v` 全绿（含 2 项负控 + 4 项语义变异）。
4. 跨期回归（`063`, `062`, `061`, `060`, `058`, `056`, `054`, `052`, `048`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用 `vendor/cosmokit/src/misc.at` 精确 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `llm/stream` 包装通过 `[Symbol.asyncIterator]` 实现异步惰性检查点：仅在首次 `.next()` 时等待 `ctx.sessions.flush(session)` 完成后才构造并委托下游 `next()`。
- `tools/execute` 与 `agent/pre-step` 始终返回 `Promise`（同步抛错转换为 rejected Promise）；嵌套工具调用（`parent !== undefined`）复用外层检查点；检查点期间取消则返回标准 `TOOL_ABORTED_BEFORE_DISPATCH` 错误结果而不调用 `next()`。
