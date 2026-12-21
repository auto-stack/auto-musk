# PLAN-073 · `@deepseek-ai/dsh-attachment` 附件存储接缝、准入与请求投影几何（整包闭合 6/6）

- **状态**：已完成（R1 `FAIL` → `b2149f5` → R2 `VERDICT: PASS`，`blocking_findings: 0`；[报告](../reports/073-dsh-attachment.md) · [复审](../reviews/073-dsh-attachment.md)）
- **包名**：`@deepseek-ai/dsh-attachment`（闭合 `6/6` 源文件；`scc_deferred_sources = []`；解锁 84 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-002`, `PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-034`, `PLAN-048`
- **worktree / 分支**：`D:/autostack/.wt/musk-073/auto-musk` / `plan-073-dev`

## 目标源文件

1. `packages/attachment/attachment/src/brand.ts`（blob `e783076982f39fb329de0284fdd6bc98a02f6db1`）→ `packages/attachment/attachment/src/brand.at`
2. `packages/attachment/attachment/src/error.ts`（blob `2a933daa08a7ffe3055c02f7c10029b0390c59d5`）→ `packages/attachment/attachment/src/error.at`
3. `packages/attachment/attachment/src/types.ts`（blob `bc84ed6654909fb3cedec03e8640a358a00d5198`）→ `packages/attachment/attachment/src/types.at`
4. `packages/attachment/attachment/src/request-projection.ts`（blob `4e809a3632e0c6b615543bc68b9b492428de26bb`）→ `packages/attachment/attachment/src/request_projection.at`
5. `packages/attachment/attachment/src/admission.ts`（blob `8a5b5ab41bb929cf977cb7be7d7f332d01e21022`）→ `packages/attachment/attachment/src/admission.at`
6. `packages/attachment/attachment/src/index.ts`（blob `802df0cb6ba8b0d04d2d50db57319092e7890354`）→ `packages/attachment/attachment/src/index.at`

上游包清单：`packages/attachment/attachment/package.json`（blob `c898b4a7b2f27fa350f81f3daf1e60a36c1cf02a`）。

## 冻结上游规格（Vitest，3 份 `.spec.ts`）

- `packages/attachment/attachment/tests/admission.spec.ts`（blob `bc50c6068af8542bd2526ccf9f1a16c2ce62deff`，`13` 用例）
- `packages/attachment/attachment/tests/index.spec.ts`（blob `159dafd61fde71dc6107d9f49b5140f8c5aebc3b`，`10` 用例）
- `packages/attachment/attachment/tests/request-projection.spec.ts`（blob `2db1578863499cd5846534a4eda8b5803b85069e`，`8` 用例）
- 合计预期：`31` 项用例。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 073 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 073 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖全部 5 份运行时 `.ts`）。
3. `python -B -m unittest tests/test_dsh_073_attachment.py -v` 全绿（含 2 负控 + 4 语义变异）。
4. 跨期回归（`072`, `071`, `070`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `admission.at` 使用纯 Auto RFC 4648 规范化 base64 解码与回编码校验（拒绝非规范填充、空白、非零尾位及图片空载荷；文件空载荷合法返回 0 字节 `Uint8Array`）。
- `request_projection.at` 使用纯 Auto IEEE-754 `f64` 牛顿迭代 `sqrt`、`floor`、`round` 与向内收缩循环（统一经 `n.to(f64)` 与 `x.to(i64)` 转换）。
- `error.at` 继承 `dsh_llm.index.js_harness_error_proto` 并以结构化 `code` 集合匹配支持跨包 `is_attachment_error` / `is_image_admission_error`。

## 验收与复审结果（`b2149f5`）

- `verify.py check-source 073`：PASS（`manifests=397`, `vendor=9`, `symbols=11`, `scc_deferred_sources=[]`）。
- `verify.py compare 073`：PASS（`vitest=31/31`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=9ef5a979fe4c1374`；`ts-resolved-imports.json` 覆盖全部 5 份运行时 `.ts`）。
- `tests/test_dsh_073_attachment.py`：`3/3 OK`（`948.899s`）；`tests/test_dsh_011_verify_contract.py`：`4/4 OK`（`299.876s`）。
- 跨期回归：`072` (`41/41`)、`071` (`32/32`)、`070` (`12/12`)、`027` (`skip(probe)`) 全部 PASS。
- 独立复审：R1 `28c7449f-52f3-41a6-81f5-88036e490cc4`（`FAIL`, 2 阻塞）→ 修复提交 `b2149f5` → R2 `ff71973e-2ce1-4804-a37c-c8a20134b72d`（`PASS`, `blocking_findings: 0`, `non_blocking_findings: 3`）。
