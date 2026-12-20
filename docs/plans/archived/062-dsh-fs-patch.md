# PLAN-062 · `@deepseek-ai/dsh-fs-patch` Codex 风格补丁解析与 LF 文本更新器（整包闭合 4/4）

- **状态**：已完成（2026-12-20，独立复审 `VERDICT: PASS`，`blocking_findings: 0`；[交付报告](../../reports/062-dsh-fs-patch.md) · [复审报告](../../reviews/062-dsh-fs-patch.md)）
- **包名**：`@deepseek-ai/dsh-fs-patch`（闭合 `4/4` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`
- **worktree / 分支**：`D:/autostack/.wt/musk-062/auto-musk` / `plan-062-dev`

## 目标源文件

1. `packages/fs/fs-patch/src/types.ts`（54L，blob `bc58ac84187b8f11bcc7f8551bd694a83c326f42`）→ `packages/fs/fs-patch/src/types.at`
2. `packages/fs/fs-patch/src/parse.ts`（175L，blob `8aa513289e65511f447e7c543b6843a4782ecfae`）→ `packages/fs/fs-patch/src/parse.at`
3. `packages/fs/fs-patch/src/apply.ts`（116L，blob `718627d760d9058c2596c60aacf16bddd52099b3`）→ `packages/fs/fs-patch/src/apply.at`
4. `packages/fs/fs-patch/src/index.ts`（5L，blob `8fe23a4d056d3663b5d30aa8483d6b1cc66e367f`）→ `packages/fs/fs-patch/src/index.at`

上游包清单：`packages/fs/fs-patch/package.json`（blob `4e0c4b9a4a92e6af08a8701c80d3a9e16f6a569b`）；上游许可证（MIT + OpenAI Codex Apache-2.0）：`upstream/licenses/dsh-fs-patch-LICENSE`（blob `1a23d166d15f3b5e44ecc5a813b787a018172872`）。

## 冻结上游规格（Vitest，2 份 `.spec.ts`）

- 主规格：`packages/fs/fs-patch/tests/parse.spec.ts`（blob `5e10ffbf7e199f9611900105d4f411edd3e4b1d3`）
- 附加规格：`packages/fs/fs-patch/tests/apply.spec.ts`（blob `fb9fd0061e619322b2bced15b464344e2df6abe6`）
- 说明：实测 `vitest-report.json` 精确固定 `expected_vitest_count=147` / `pending=0` / `total=147`（`apply.spec.ts` 88、`parse.spec.ts` 59）。

## 验收门槛

1. [x] `python -B tools/dsh/verify.py check-source 062 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（`manifests=397 vendor=9 symbols=10`），`scc_deferred_sources == []`。
2. [x] `python -B tools/dsh/verify.py compare 062 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（r3：`vitest=147/147`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=d5a8878d4065d8c8`, 运行时 `ts_resolved_imports`: `apply.ts`, `index.ts`, `parse.ts`）。
3. [x] `python -B -m unittest tests/test_dsh_062_fs_patch.py -v` 全绿（`Ran 3 tests in 709.170s — OK`，含 2 项负控 + 4 项语义变异）。
4. [x] 跨期回归（`061`, `060`, `036`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `VERDICT: PASS`（`blocking_findings: 0`）后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部文件 LF-only（`0` CRLF）。
- Unicode `\p{White_Space}` 使用精确的 25 个 BMP 码点谓词，显式排除 BOM（`0xFEFF`）。
- `apply_hunks` 实现与上游一致的四遍 `seek_sequence`（恒等 / 去尾空白 / 去首尾空白 / 标点归一化）、EOF 尾候选、`""` 哨兵重试（失败返回独立拷贝）、稳定排序反向替换与 `NormalizeToLf` 尾部 LF 语义。
