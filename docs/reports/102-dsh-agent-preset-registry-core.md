# PLAN-102 交付报告 · `@deepseek-ai/dsh-agent-preset-registry` 核心模块（第 1/2 片，6/8）

- **状态**: 已完成并通过独立只读复审（R1 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 6`）
- **功能提交**: `8faa0fc`（`plan-102-dev`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/preset/agent-preset-registry/src/{preset,definition,session,types,display,composition-inventory}.ts`（6/8；`mount.ts`/`index.ts` 推迟至 `PLAN-103`）
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包导入均为桶导出 `*.index.*`；全部 20 个文件 LF-only）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 102` | `PASS`（`manifests=397`, `vendor=9`, `symbols=21`） |
| `compare 102` | `PASS`（Vitest `6/6`, `pending=0`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `a2r_dispatches=1`, `legacy_dispatches=0`, `bin_sha256=624a89de86b44f1a`） |
| `compare 028`（`vendor/loader` 回归） | `PASS`（Vitest `11/11`, `pending=0`, `type_probe=0`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=08947a6b45f4b32b`） |
| `compare 029`（`vendor/loader` 回归） | `PASS`（Vitest `skip(probe)`, `pending=0`, `type_probe=0`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=05e2e7f9c467182d`） |
| `compare 030`（`vendor/loader` 回归） | `PASS`（Vitest `5/5`, `pending=0`, `type_probe=0`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=f4862557e3ff3838`） |
| `test_dsh_102_agent_preset_registry_core.py` + `011` | `7/7 OK`（`Ran 7 tests in 2319.343s -> OK`，2 负例 + 5/5 非等价变异被杀 + 4/4 verify 契约） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 6`（子代理 `fc495371-f344-4b7b-bf7f-c288f18be972`） |

## 关键记录

- **`vendor/loader/src/config_utils.at` 上游对齐修复**：
  - 根因：上游 `vendor/loader/src/config/utils.ts` 通过 `new Function('ctx', 'expr', 'with (ctx) { return eval(expr) }')` 执行表达式，对未绑定标识符抛出 `ReferenceError`；原纯 Auto `parse_primary` 直接 `proxy_get` 返回 `undefined`，导致 `PLAN-102` 第 6 步 `case_4_v04_composition_inventory` 中 `$.read.rows[3].enabled` 与 `rows[4].enabled` 由 `"conditional"` 漂移为 `true`。
  - 修复：在 `parse_primary`（`vendor/loader/src/config_utils.at:467-469`）检查 `!proxy_has(ctx.share(), JsKey.str(ident.clone()))` 并 `fail("ReferenceError: " + ident + " is not defined")`；同时在 `parse_unary` 的 `typeof` 分支保护裸未绑定标识符返回 `"undefined"`（保留 `typeof unknown.x`/`typeof unknown[0]` 抛 `ReferenceError`）。未在测试 `eval_expr` 回调中做任何特判绕过。
  - 回归：`compare 028`/`029`/`030` 全部 `PASS`、`first_diff=null`、`legacy_dispatches=0`。
- 6 项非阻塞记录（`typeof (unknown)` 括号未解包、`composition_inventory.at:213` 字面量 `2`、字节前缀切片与 UTF-16 差异、`display.at` 显式 ID 匹配规避原型键、`session.at` 鸭子类型 schema、`ci_entries_array` 100000 迭代上限）见复审报告。
