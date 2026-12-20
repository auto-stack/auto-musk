# PLAN-065 · `@deepseek-ai/dsh-sandbox` 抽象进程沙箱接缝、根路径推导、升级审批与诊断（整包闭合 5/5）

- **状态**：已完成（[交付报告](../reports/065-dsh-sandbox.md) · [复审](../reviews/065-dsh-sandbox.md)）
- **包名**：`@deepseek-ai/dsh-sandbox`（闭合 `5/5` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-002`, `PLAN-010`, `PLAN-027`, `PLAN-036`, `PLAN-048`, `PLAN-052`
- **worktree / 分支**：`D:/autostack/.wt/musk-065/auto-musk` / `plan-065-dev`

## 目标源文件

1. `packages/sandbox/sandbox/src/index.ts`（blob `69d9100f66c251b3f58121f669123effdaeca29c`）→ `packages/sandbox/sandbox/src/index.at`
2. `packages/sandbox/sandbox/src/locales.ts`（blob `0de279118ff546d365c9b49582bed5fd0819d399`）→ `packages/sandbox/sandbox/src/locales.at`
3. `packages/sandbox/sandbox/src/roots.ts`（blob `363469ae4280a3fe0a5d9bd163b2801be7ef6335`）→ `packages/sandbox/sandbox/src/roots.at`
4. `packages/sandbox/sandbox/src/diagnostics.ts`（blob `d515ab20f739fa30b2dc5d2bd70dcd2f2f5e855c`）→ `packages/sandbox/sandbox/src/diagnostics.at`
5. `packages/sandbox/sandbox/src/escalation.ts`（blob `7e0193b6c8b3a91119584e60223b376e42da26b2`）→ `packages/sandbox/sandbox/src/escalation.at`

上游包清单：`packages/sandbox/sandbox/package.json`（blob `512566578c3065473f92fc7b4298f888caeb6415`）。

## 冻结上游规格（Vitest，4 份 `.spec.ts`）

- `packages/sandbox/sandbox/tests/vocabulary.spec.ts`（blob `8c3002a4ea8695eceac47ec6b8e45642874bbcb2`）
- `packages/sandbox/sandbox/tests/diagnostics.spec.ts`（blob `9ddd5237e1bad10e664ea2bcd3d458a25f1367b9`）
- `packages/sandbox/sandbox/tests/escalation.spec.ts`（blob `f485bbd1df2446e787fad940ccc894c0959de0f7`）
- `packages/sandbox/sandbox/tests/roots.spec.ts`（blob `27e2a0ae40d3d202fc3cc6469f59313b484a4596`）
- 说明：共 54 项 Vitest 用例；Win32 主机无符号链接特权，遵循 `PLAN-035` / `PLAN-040` 先例通过 `vitest_exclude_names` 排除 `roots.spec.ts` 中 `"workspace-write deduplicates physical extra directories and rejects symlink aliases"`（`53/54` passed、`1` pending，对应语义由双端探针 `case_4_v04_diagnostics_and_roots` 在 Win32 上以临时目录 junction 及 Auto 内存 VFS 符号链接实时覆盖）。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 065 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 065 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 4 份 Vitest 数量、`pending=1 (win32) / 0 (POSIX)`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖全部 5 份运行时源文件）。
3. `python -B -m unittest tests/test_dsh_065_sandbox.py -v` 全绿（含 2 项负控 + 4 项语义变异）。
4. 跨期回归（`064`, `063`, `062`, `061`, `060`, `048`, `036`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量（对齐 `vendor/cosmokit/src/misc.at:5-19`），全部文件 LF-only（`0` CRLF）。
- `SandboxUnavailableError`、`SandboxPreparationError`、`SandboxInvalidRootError`、`SandboxEscalationError` 均继承 `dsh_llm.index.js_harness_error_proto()`，保持 `instanceof HarnessError` 与错误码/原因链契约。
- `roots.at` 与 `diagnostics.at` 中的宿主文件系统操作（`realpathSync.native`、`statSync`、`accessSync`、`os.tmpdir()`）经纯 Auto 可注入内存 VFS（`sandbox_fs_*`）承载，并在对应 `.toml` `[gaps]` 中记录边界。
