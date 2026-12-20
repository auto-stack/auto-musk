# PLAN-063 · `@deepseek-ai/dsh-agent-default-model` 默认模型选择配置服务（整包闭合 1/1）

- **状态**：已完成（2026-12-20，独立复审 R2 `VERDICT: PASS`，`blocking_findings: 0`；[交付报告](../../reports/063-dsh-agent-default-model.md) · [复审报告](../../reviews/063-dsh-agent-default-model.md)）
- **包名**：`@deepseek-ai/dsh-agent-default-model`（闭合 `1/1` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-038`, `PLAN-039`, `PLAN-048`, `PLAN-056`
- **worktree / 分支**：`D:/autostack/.wt/musk-063/auto-musk` / `plan-063-dev`

## 目标源文件

1. `packages/core/agent-default-model/src/index.ts`（97L，blob `bfaffed66db62c2152079d76dc2171270bde1cc7`）→ `packages/core/agent-default-model/src/index.at`

上游包清单：`packages/core/agent-default-model/package.json`（blob `cbb98e0cb3ee95a727a1e7af0020c556fd23d4cb`）。

## 冻结上游规格（Vitest，1 份 `.spec.ts`）

- 主规格：`packages/core/agent-default-model/tests/agent-default-model.spec.ts`（blob `026f97480308e697e1b8ac6ca576c083df9992ee`）
- 说明：实测 `vitest-report.json` 精确固定 `expected_vitest_count=3` / `pending=0` / `total=3`。

## 验收门槛

1. [x] `python -B tools/dsh/verify.py check-source 063 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（`manifests=397 vendor=9 symbols=2`），`scc_deferred_sources == []`。
2. [x] `python -B tools/dsh/verify.py compare 063 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（r4：`vitest=3/3`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=68ddf5bb90c45a23`, `ts_resolved_imports` 覆盖 `packages/core/agent-default-model/src/index.ts`）。
3. [x] `python -B -m unittest tests/test_dsh_063_agent_default_model.py -v` 全绿（`Ran 3 tests in 613.724s — OK`，含 2 项负控 + 4 项语义变异）。
4. [x] 跨期回归（`062`, `061`, `060`, `056`, `048`, `038`, `039`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 R2 `VERDICT: PASS`（`blocking_findings: 0`）后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用 `vendor/cosmokit/src/misc.at` 精确 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `saveSelection(next)` 始终返回 `Promise<void>`，在入队前立即快照 `next` 的 `provider` / `model` / 可选 `reasoningEffort` 字段，以保证调用方后续修改不污染待提交写操作；失败写操作仅拒绝其调用方，不阻塞后续排队保存。
