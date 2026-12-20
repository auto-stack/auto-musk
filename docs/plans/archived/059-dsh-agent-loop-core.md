# PLAN-059 · `@deepseek-ai/dsh-agent-loop` 常量、流帧封装、运行时上下文/系统提示投影与收件箱（第 1/2 片）

- **状态**：已完成（基线 `deda351` + R2 修复 `3207346`，独立复审 R2 `PASS`，`blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-agent-loop`（`4/6` 源文件；`scc_deferred_sources = ["packages/core/agent-loop/src/agent.ts", "packages/core/agent-loop/src/index.ts"]`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-036`, `PLAN-043`, `PLAN-046`, `PLAN-047`, `PLAN-048`, `PLAN-051`, `PLAN-052`, `PLAN-053`, `PLAN-055`, `PLAN-056`
- **worktree / 分支**：`D:/autostack/.wt/musk-059/auto-musk` / `plan-059-dev`

## 目标源文件

1. `packages/core/agent-loop/src/constants.ts`（5L，blob `3f5510967a045d2f3b3e566b50f971ade6ec1ecf`）→ `packages/core/agent-loop/src/constants.at`
2. `packages/core/agent-loop/src/assistant-stream.ts`（126L，blob `8cbcc9e3c2bf16af84f884bd7db3aa8ea455625a`）→ `packages/core/agent-loop/src/assistant_stream.at`
3. `packages/core/agent-loop/src/runtime-context.ts`（165L，blob `6a1a48f263eada036a212573d1a47cd17b7da00a`）→ `packages/core/agent-loop/src/runtime_context.at`
4. `packages/core/agent-loop/src/inbox.ts`（216L，blob `affe0c6b2f653888dc2177fd2987c6082a93f758`）→ `packages/core/agent-loop/src/inbox.at`

推迟至 `PLAN-060`（第 2/2 片，闭合 `6/6`）：
- `packages/core/agent-loop/src/agent.ts`（blob `7ec43dd1323edc6e2b488d7c9d35fdd2d323abbd`）
- `packages/core/agent-loop/src/index.ts`（blob `bda53c3b56788393d9d0c433690a4404fd0e766f`）

## 冻结上游规格（Vitest）

- `packages/core/agent-loop/tests/inbox.spec.ts`（blob `d8ae3b3ba5576bf12a8314d18ab591e6abe66735`）
- `packages/core/agent-loop/tests/runtime-context.spec.ts`（blob `242f682745ef59d30b1bb9d21d5ff8cb5718fcc5`）
- `packages/core/agent-loop/tests/system-prompt-projection.spec.ts`（blob `9b58a2e8d9e994164c263fa3b07c3b838930fbce`）

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 059 --repo D:/github/deepseek-harness` 通过，`scc_deferred_sources == ["packages/core/agent-loop/src/agent.ts", "packages/core/agent-loop/src/index.ts"]`。
2. `python -B tools/dsh/verify.py compare 059 --repo D:/github/deepseek-harness` 通过（精确固定 `expected_vitest_count`，`vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_059_agent_loop_core.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. 跨期回归（`compare 058`, `056`, `053`, `052`, `048`, `027`, `tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经桶入口 `<pkg>.index.*` 导入，全部 `JsCallable <= 2` 字段，严格使用 `vendor/cosmokit/src/misc.at` 精确 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `AssistantStreamAttempt` 与 `ReactLoopInbox` 通过 `cordis.index.create_proxy`（`JsProxyHandler`）提供实时只读 getter（`ended`, `stream`, `usage`, `finish`, `replayState` 与 `nextTurn`, `nextStep`, `hasPending`），拒绝外部写入。
- `SystemPromptProjection` 兼容 `session.surface.nodes` 与 `dsh_session` 的 `session.surface._getNodes()`；多块/非文本 system 节点返回 `text = undefined`（不视为 `""`）。
- `RuntimeContextProjection` 使用 3 态 `retained`（`0=undefined`, `1=null`, `2={ seq, sections }`），基于 UTF-16 码元按 `/<\/system-reminder\s*>/gi` 原大小写转义为 `<\/...`。
- `PLAN_SPECS["059"].ts_typeprobe_exact_optional = False`：与 `PLAN_SPECS["046"]`–`["058"]` 一致。

## 最终验证证据

- `check-source 059`：PASS（`commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=8`, `scc_deferred_sources=["packages/core/agent-loop/src/agent.ts", "packages/core/agent-loop/src/index.ts"]`）。
- `compare 059`（R2 `3207346`）：PASS（`vitest=28/28`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=5b2fe5a4ad0e22fb`）。
- `tests/test_dsh_059_agent_loop_core.py`（R2）：`3/3 OK`（`754.499s`）。
- `tests/test_dsh_011_verify_contract.py`（R1）：`4/4 OK`（`136.007s`）。
- 跨期回归（R1）：`058`（`208/208`）、`056`（`28/28`）、`053`（`81/81`）、`052`（`475/475`）、`048`（`139/139`）、`027`（`skip(probe)`）全绿。
- 独立复审：[059-dsh-agent-loop-core.md](../../reviews/059-dsh-agent-loop-core.md)（R1 `FAIL` 2 项已在 `3207346` 修复 → R2 `VERDICT: PASS`，`blocking_findings: 0`）；交付报告：[059-dsh-agent-loop-core.md](../../reports/059-dsh-agent-loop-core.md)。
