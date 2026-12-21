# PLAN-073 · `@deepseek-ai/dsh-attachment` 附件存储接缝、准入与请求投影几何（整包闭合 6/6）

- **状态**：进行中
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
- `request_projection.at` 使用纯 Auto IEEE-754 `f64` 牛顿迭代 `sqrt`、`floor`、`round` 与向内收缩循环（避免 `int.to_f64()`，统一经 `JsVal.of_int(n).as_f64()`）。
- `error.at` 继承 `dsh_llm.index.js_harness_error_proto` 并以结构化 `code` 集合匹配支持跨包 `is_attachment_error` / `is_image_admission_error`。
