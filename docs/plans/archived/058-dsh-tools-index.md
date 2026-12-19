# PLAN-058 · `@deepseek-ai/dsh-tools` 批处理调度、执行管线、服务注册表与入口桶（第 2/2 片）

- **状态**：已完成（基线 `19848f2`，独立复审 `PASS`，`blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-tools`（闭合 `10/10` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-034`, `PLAN-036`, `PLAN-043`, `PLAN-046`, `PLAN-048`, `PLAN-049`, `PLAN-052`, `PLAN-053`, `PLAN-056`, `PLAN-057`
- **worktree / 分支**：`D:/autostack/.wt/musk-058/auto-musk` / `plan-058-dev`

## 目标源文件

1. `packages/core/tools/src/batch.ts`（285L，blob `e9a378d997e6a05c305e3bcc1ae6d2e124641f6d`）→ `packages/core/tools/src/batch.at`
2. `packages/core/tools/src/pipeline.ts`（794L，blob `1a13c087481cdf9fe9a7a1a2c10796eebcc3eb96`）→ `packages/core/tools/src/pipeline.at`
3. `packages/core/tools/src/index.ts`（412L，blob `0cb307d1cb40ea47ab444966f83627994a9adba2`）→ `packages/core/tools/src/index.at`

附带最小内部增量：
- `packages/core/tools/pac.at`：新增 `dsh_timeout`（`../../util/timeout`）与 `dsh_scope`（`../scope`）依赖。
- `packages/core/tools/src/contracts.at`：新增私有符号品牌 `k_tool_output_error()` 与 `is_tool_output_error(err JsVal) bool`，供 `pipeline.at` 的 `snapshotProjection` 精确判定 `ToolOutputError`。

## 冻结上游规格（Vitest）

- `packages/core/tools/tests/tools.spec.ts`（blob `8f4455c6214225c90322ae8fb80db860b57cdebf`）
- `packages/core/tools/tests/activation.spec.ts`（blob `eab5565af8a79cc76a7ed3ff69e67b420f6ab347`）
- `packages/core/tools/tests/execution-mode.spec.ts`（blob `d506ad08a8480dc48a06300f71d3816bceda4d2c`）
- `packages/core/tools/tests/properties.spec.ts`（blob `1d69ae1dfe14790754415a81811228d78291571f`）
- `packages/core/tools/tests/scoped.spec.ts`（blob `e17c2ec1ecb8bdec9c3883cd474c7fbf7232d979`）

明确超出本计划范围的上游测试文件：
- `packages/core/tools/tests/gen-tool-catalog.spec.ts`：导入 `@deepseek-ai/dsh-schedule`，属于目录生成脚本测试，而非 `dsh-tools` 核心运行时。
- `packages/core/tools/tests/exports.built.e2e.ts`：测试构建产物 `lib/` 的导出，不属于源码级对照范围。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 058 --repo D:/github/deepseek-harness` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 058 --repo D:/github/deepseek-harness` 通过（精确固定 `expected_vitest_count`，`vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_058_tools_index.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. 跨期回归（`compare 057`, `056`, `055`, `049`, `052`, `043`, `027`, `tests/test_dsh_011_verify_contract.py`, `tests/test_dsh_057_tools_schema.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与已知边界说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经桶入口 `<pkg>.index.*` 导入，全部 `JsCallable <= 2` 字段，严格使用 `vendor/cosmokit/src/misc.at` 精确 `TAG_*` 常量。
- `batch.at` 自实现严格 UTF-16 JSON 解析器 `batch_json_parse`（使用 `str_to_utf16` 与 `define_data_descriptor` 处理 `__proto__`，拒绝根值后多余非空白字符），不依赖按字节索引且不拒绝尾随垃圾的 `schemastery.index.js_json_parse`。
- `pipeline.at` 的 `notifyResult` 遵守 `cordis.index.EventsService.dispatch('emit', ...)` 的 `v_dispatch_bound` 契约，仅向每个回调传入 `[exec, result]`。
- `index.at` 仅再导出上游 `index.ts` 列出的模块（`contracts`, `executor`, `schema`, `json_schema`, `presentation`, `ToolsService`, `ToolRuntime`），不导出 `pipeline.at`、`batch.at` 或 `error_codes.at`。
- `PLAN_SPECS["058"].ts_typeprobe_exact_optional = False`：与 `PLAN_SPECS["046"]`–`["057"]` 一致。

## 最终验证证据

- `check-source 058`：PASS（`commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=9`, `scc_deferred_sources=[]`）。
- `compare 058`：PASS（`vitest=208/208`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=391e559ec9568bfb`）。
- `tests/test_dsh_058_tools_index.py`：`3/3 OK`（`2129.470s`）。
- `tests/test_dsh_057_tools_schema.py`：`3/3 OK`（`2274.419s`；补齐 `PLAN_SPECS["057"].auto_pac_deps` 的 `dsh_scope` 后通过）。
- `tests/test_dsh_011_verify_contract.py`：`4/4 OK`（`314.915s`）。
- 跨期回归：`057`（`36/36`）、`056`（`28/28`）、`055`（`22/22`）、`049`（`87/87`）、`052`（`475/475`）、`043`（`60/60`）、`027`（`skip(probe)`）全绿。
- 独立复审：[058-dsh-tools-index.md](../../reviews/058-dsh-tools-index.md)（`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 5`）；交付报告：[058-dsh-tools-index.md](../../reports/058-dsh-tools-index.md)。
