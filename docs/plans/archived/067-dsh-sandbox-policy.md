# PLAN-067 · `@deepseek-ai/dsh-sandbox-policy` 沙箱策略服务、会话模式覆盖与运行时上下文（整包闭合 2/2）

- **状态**：已完成（基线 `5adf21ea932c4bb752e47f404bbe726876e54f4c`，复审 `VERDICT: PASS`，`blocking_findings: 0`；[交付报告](../../reports/067-dsh-sandbox-policy.md) · [复审](../../reviews/067-dsh-sandbox-policy.md)）
- **包名**：`@deepseek-ai/dsh-sandbox-policy`（闭合 `2/2` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-036`, `PLAN-048`, `PLAN-049`, `PLAN-052`, `PLAN-053`, `PLAN-056`, `PLAN-065`
- **worktree / 分支**：`D:/autostack/.wt/musk-067/auto-musk` / `plan-067-dev`

## 目标源文件

1. `packages/sandbox/sandbox-policy/src/index.ts`（blob `8f8d5023ac4f431fd01cf416a5cfab4ecc8b9476`）→ `packages/sandbox/sandbox-policy/src/index.at`
2. `packages/sandbox/sandbox-policy/src/session-mode.ts`（blob `0bc7110efc3bf4c3a0a614d4eec768cf43d7adfd`）→ `packages/sandbox/sandbox-policy/src/session_mode.at`

上游包清单：`packages/sandbox/sandbox-policy/package.json`（blob `882980eb41212316e6d6b1572d86410218b43715`）。

## 冻结上游规格（Vitest，1 份 `.spec.ts`）

- `packages/sandbox/sandbox-policy/tests/policy.spec.ts`（blob `954f789c0241436bdeeb498d706f87abb5bb3c5d`）
- 说明：以首次 `vitest-report.json` 实际统计精确固定 `expected_vitest_count` / `pending` / `total`（注意其中 1 项为 `it.skipIf(process.platform === 'win32')`）。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 067 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 067 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖全部 2 份运行时源文件）。
3. `python -B -m unittest tests/test_dsh_067_sandbox_policy.py -v` 全绿（含 2 项负控 + 4 项语义变异）。
4. 跨期回归（`066`, `065`, `064`, `053`, `052`, `049`, `048`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `SandboxPolicyService` 状态槽与 `this.ctx` 均经 `proxy_get` 读取，保证 `registerWritableRoot` 的 `effect` 归属调用方作用域。
- `process.cwd()` 回退与 `node:path.isAbsolute` 通过纯 Auto 可注入状态 `sandbox_policy_set_cwd` 与纯 Auto 路径判定实现，记录于 `index.toml` `[gaps]`。
