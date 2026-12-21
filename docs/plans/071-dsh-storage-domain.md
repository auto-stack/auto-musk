# PLAN-071 · `@deepseek-ai/dsh-storage-domain` 领域数据形态、校验与写入链（整包闭合 5/5）

- **状态**：进行中
- **包名**：`@deepseek-ai/dsh-storage-domain`（闭合 `5/5` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-068`
- **worktree / 分支**：`D:/autostack/.wt/musk-071/auto-musk` / `plan-071-dev`

## 目标源文件

1. `packages/storage/storage-domain/src/error.ts`（blob `b768c2af35e0b7ae8b0ed72a38322e1e7bd1fea2`）→ `packages/storage/storage-domain/src/error.at`
2. `packages/storage/storage-domain/src/events.ts`（blob `610182d07ad07c953216fae7302693d1fec64428`）→ `packages/storage/storage-domain/src/events.at`
3. `packages/storage/storage-domain/src/spec.ts`（blob `7ae5f512d072c71e90c5187d220b0e35b064bb1b`）→ `packages/storage/storage-domain/src/domain_spec.at`（避开 Auto 保留关键字 `spec`）
4. `packages/storage/storage-domain/src/domain.ts`（blob `f7450a0b86dccc92a788103c1b7cdb14e196a229`）→ `packages/storage/storage-domain/src/domain.at`
5. `packages/storage/storage-domain/src/index.ts`（blob `e02b97049a986d7767347e6a415a281151713ebc`）→ `packages/storage/storage-domain/src/index.at`

上游包清单：`packages/storage/storage-domain/package.json`（blob `4fff49fda2464f9323e2d53afdf95ba5aeac3751`）。

## 冻结上游规格（Vitest，1 份 `.spec.ts`）

- `packages/storage/storage-domain/tests/domain.spec.ts`（blob `a281104e05b27ff5e1d1115dfcbde2996d753950`），预期 `32` 项用例。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 071 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 071 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖全部 4 份运行时 `.ts`）。
3. `python -B -m unittest tests/test_dsh_071_storage_domain.py -v` 全绿（含 2 项负控 + 4 项语义变异）。
4. 跨期回归（`070`, `069`, `068`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `DomainImpl.global` 与 `KvTableImpl.size` 均经 `create_proxy`（`JsProxyHandler`）动态求值并执行 `assertReadable()` / 未声明抛出守卫。
