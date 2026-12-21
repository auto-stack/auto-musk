# PLAN-070 · `@deepseek-ai/dsh-chunked-list` 持久化分块追加列表与严格校验（整包闭合 1/1）

- **状态**：已完成（基线 `c81e665de342656f6a3eed89f45d215867dd5067`，复审 `VERDICT: PASS`，`blocking_findings: 0`；[交付报告](../../reports/070-dsh-chunked-list.md) · [复审](../../reviews/070-dsh-chunked-list.md)）
- **包名**：`@deepseek-ai/dsh-chunked-list`（闭合 `1/1` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`
- **worktree / 分支**：`D:/autostack/.wt/musk-070/auto-musk` / `plan-070-dev`

## 目标源文件

1. `packages/util/chunked-list/src/index.ts`（blob `98078079fe383cddb7f2cdec1cd5ab00771a9efd`）→ `packages/util/chunked-list/src/index.at`

上游包清单：`packages/util/chunked-list/package.json`（blob `faf1a1c350d29f12e739dead098fbec5ec466e0a`）。

## 冻结上游规格（Vitest，1 份 `.spec.ts`）

- `packages/util/chunked-list/tests/chunked-list.spec.ts`（blob `24946e3ad55e251e24120704f5ae4236fa70809e`），共 `12` 项用例（4 `it` + 8 `it.each`）。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 070 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 070 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（`vitest=12/12`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖 `index.ts`）。
3. `python -B -m unittest tests/test_dsh_070_chunked_list.py -v` 全绿（含 2 项负控 + 4 项语义变异）。
4. 跨期回归（`069`, `068`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `chunked_list_schema` 返回 `{ parse, safeParse }` 严格校验非空 `values`（`1..64`）、拒绝未知字段并递归校验 `previous`。
