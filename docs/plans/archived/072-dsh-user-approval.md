# PLAN-072 · `@deepseek-ai/dsh-user-approval` 审批能力服务、策略投影与取消竞速（整包闭合 2/2）

- **状态**：已完成
- **包名**：`@deepseek-ai/dsh-user-approval`（闭合 `2/2` 源文件；`scc_deferred_sources = []`；解锁 111 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-043`, `PLAN-048`, `PLAN-049`, `PLAN-052`, `PLAN-053`, `PLAN-056`
- **worktree / 分支**：`D:/autostack/.wt/musk-072/auto-musk` / `plan-072-dev`

## 目标源文件

1. `packages/interaction/user-approval/src/types.ts`（blob `12b8106d3460c80f952a754b4420c6dcbfb217c2`）→ `packages/interaction/user-approval/src/types.at`
2. `packages/interaction/user-approval/src/index.ts`（blob `df48aca514cbf47509a3a499dbe866a6e9015b89`）→ `packages/interaction/user-approval/src/index.at`

上游包清单：`packages/interaction/user-approval/package.json`（blob `7caf59d3d5a257ff00c4718c0fb41bb4b3407bb5`）。

## 冻结上游规格（Vitest，2 份 `.spec.ts`）

- `packages/interaction/user-approval/tests/approval.spec.ts`（blob `03886992f32ce58001763686f306a3f6f4eb4946`，`32` 用例）
- `packages/interaction/user-approval/tests/projection.spec.ts`（blob `7ed69a8b6cee9be545aa42193b2dbd21b39b10b0`，`9` 用例）
- 合计预期：`41` 项用例。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 072 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 072 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖 `index.ts` 与 `types.ts`）。
3. `python -B -m unittest tests/test_dsh_072_user_approval.py -v` 全绿（含 2 负控 + 4 语义变异）。
4. 跨期回归（`071`, `070`, `069`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `decide` 预先进入 Promise 链包裹 `ctx.waterfall(scopeTarget(agent, agent), 'approval/request', ...)`，同步抛错与异步拒绝均收敛为 `'unavailable'`，非词表返回值归一化为 `'unavailable'`，`never` 策略在任何 `prepend` 监听器前直接返回 `'rejected'`，带 `AbortSignal` 时与 `abort` 事件竞速并移除监听。
