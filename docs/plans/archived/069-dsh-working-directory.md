# PLAN-069 · `@deepseek-ai/dsh-working-directory` 会话工作目录、变更日志与运行时上下文（整包闭合 2/2）

- **状态**：已完成（基线 `29ac2ff033c6d914a5e4cb5320011ade088834f1`，复审 `VERDICT: PASS`，`blocking_findings: 0`；[交付报告](../../reports/069-dsh-working-directory.md) · [复审](../../reviews/069-dsh-working-directory.md)）
- **包名**：`@deepseek-ai/dsh-working-directory`（闭合 `2/2` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-036`, `PLAN-048`, `PLAN-049`, `PLAN-052`, `PLAN-053`, `PLAN-056`, `PLAN-066`
- **worktree / 分支**：`D:/autostack/.wt/musk-069/auto-musk` / `plan-069-dev`

## 目标源文件

1. `packages/session/working-directory/src/error.ts`（blob `acae1f030763cd877f19e0c832f9eeef0a45d034`）→ `packages/session/working-directory/src/error.at`
2. `packages/session/working-directory/src/index.ts`（blob `6ef5ce027947a3f0dc5e989ab88afdbd483da5cc`）→ `packages/session/working-directory/src/index.at`

上游包清单：`packages/session/working-directory/package.json`（blob `179f521132d76b795eea7c0333d01b37dcf6acd5`）。

## 冻结上游规格（Vitest，2 份 `.spec.ts`）

- `packages/session/working-directory/tests/working-directory.spec.ts`（blob `d4769979cfce4b581a605d87b2ff8c09f54c6b35`）
- `packages/session/working-directory/tests/admission.spec.ts`（blob `ea09e87ed0a79008d096538cd0b3f46d93e68c81`）

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 069 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 069 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖 `index.ts` 与 `error.ts`）。
3. `python -B -m unittest tests/test_dsh_069_working_directory.py -v` 全绿（含 2 项负控 + 4 项语义变异）。
4. 跨期回归（`068`, `067`, `066`, `053`, `049`, `048`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `WorkingDirectoryError` 继承 `dsh_llm.index.js_harness_error_proto()` 并保留可选自有 `cause`。
- `process.cwd()` 回退与 `node:path.isAbsolute` 通过纯 Auto 可注入状态 `working_directory_set_cwd` 与纯 Auto 路径判定实现，记录于 `index.toml` `[gaps]`。
