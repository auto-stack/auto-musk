# PLAN-068 · `@deepseek-ai/dsh-storage` 存储中心、后端注册表与数据形态挂载（整包闭合 4/4）

- **状态**：已完成（基线 `f60a04b4a3b1e6783ec6007ef7b4cd7cc3ee19e8`，复审 `VERDICT: PASS`，`blocking_findings: 0`；[交付报告](../../reports/068-dsh-storage.md) · [复审](../../reviews/068-dsh-storage.md)）
- **包名**：`@deepseek-ai/dsh-storage`（闭合 `4/4` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`
- **worktree / 分支**：`D:/autostack/.wt/musk-068/auto-musk` / `plan-068-dev`

## 目标源文件

1. `packages/storage/storage/src/backend.ts`（blob `6304438155a7f2f6e3f443ae1be468236ea9b651`）→ `packages/storage/storage/src/backend.at`
2. `packages/storage/storage/src/error.ts`（blob `90065fa90ee5b34919cc234e308c311d5bf71480`）→ `packages/storage/storage/src/error.at`
3. `packages/storage/storage/src/registry.ts`（blob `136cecc2271ab5866a4cedc2be14ffbca800942b`）→ `packages/storage/storage/src/registry.at`
4. `packages/storage/storage/src/index.ts`（blob `9344558e098227ec6301a7ffdcf27b8a5590ca5e`）→ `packages/storage/storage/src/index.at`

上游包清单：`packages/storage/storage/package.json`（blob `0c8d05637e328b85308fdbceee40e8ce25461a2d`）。

## 冻结上游规格（Vitest，1 份 `.spec.ts`）

- `packages/storage/storage/tests/registry.spec.ts`（blob `c23a9a36c7c1d41c15ff5173da4842d6ef68b215`），共 `5` 项用例。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 068 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 068 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（`vitest=5/5`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖全部 4 份源文件）。
3. `python -B -m unittest tests/test_dsh_068_storage.py -v` 全绿（含 2 项负控 + 4 项语义变异）。
4. 跨期回归（`067`, `066`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `Storage.domain` getter 通过 `StorageProxy`（`cordis.index.create_proxy` + `JsProxyHandler`）动态委派 `st_form_get(forms, "domain")`，并保留 `Storage.prototype` 继承链使 `ctx.storage instanceof Storage` 成立。
- `BackendRegistry.register` 与 `Storage.mount` 均通过 `same_ref` 守卫旧释放器（stale-disposer guard）。
