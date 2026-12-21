# PLAN-066 · `@deepseek-ai/dsh-fs` 抽象文件系统服务契约、错误分类与品牌标识（整包闭合 3/3）

- **状态**：已完成（[交付报告](../reports/066-dsh-fs.md) · [复审](../reviews/066-dsh-fs.md)）
- **包名**：`@deepseek-ai/dsh-fs`（闭合 `3/3` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-002`, `PLAN-010`, `PLAN-027`, `PLAN-036`, `PLAN-048`, `PLAN-062`, `PLAN-065`
- **worktree / 分支**：`D:/autostack/.wt/musk-066/auto-musk` / `plan-066-dev`

## 目标源文件

1. `packages/fs/fs/src/index.ts`（blob `8baff464f937a4caeb89ef2f72b99ee84beb0b7b`）→ `packages/fs/fs/src/index.at`
2. `packages/fs/fs/src/types.ts`（blob `ecc8b182e5f0ed231ca54e3ed3736a4935e57689`）→ `packages/fs/fs/src/types.at`
3. `packages/fs/fs/src/errno.ts`（blob `5378ef58bd9c7139dca13f4db7ee00d8ec8b90f7`）→ `packages/fs/fs/src/errno.at`

上游包清单：`packages/fs/fs/package.json`（blob `bbc736750168a98120989896db18ab3e902b1f0a`）。

## 冻结上游规格（Vitest，2 份 `.spec.ts`）

- `packages/fs/fs/tests/errno.spec.ts`（blob `be52ee66ed772ed51678b30090331f34330290ce`）
- `packages/fs/fs/tests/service.spec.ts`（blob `0fccd4edc6190a40aa0953f4bd077feb0b3820b0`）
- 说明：以首次 `vitest-report.json` 实际统计精确固定 `expected_vitest_count` / `pending` / `total`。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 066 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 066 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖全部 3 份运行时源文件）。
3. `python -B -m unittest tests/test_dsh_066_fs.py -v` 全绿（含 2 项负控 + 4 项语义变异）。
4. 跨期回归（`065`, `064`, `062`, `048`, `036`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量（对齐 `vendor/cosmokit/src/misc.at:5-19`），全部文件 LF-only（`0` CRLF）。
- `FsError` 继承 `dsh_llm.index.js_harness_error_proto()`，`fsErrorFromErrno` 经 `dsh_llm.index.is_js_error` 与 `is_fs_error` 严格保留原对象或包装 `cause`。
- `FileSystem` 继承 Cordis `Service('fs')`，从 `ctx.reflect._root_id` 取根 ID；`watch()` 同步执行 `signal.throwIfAborted()` 后返回 rejected `Promise(FsError('...', 'FS_IO_ERROR'))`。
