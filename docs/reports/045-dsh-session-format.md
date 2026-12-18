# PLAN-045 交付报告 · Session Format 格式基础包（`@deepseek-ai/dsh-session-format`）

> 2026-12-18。[归档 Plan](../plans/archived/045-dsh-session-format.md) · [独立复审](../reviews/045-dsh-session-format.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r4-a--核心底座与协议叶子)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-session-format` 全部 8 份源文件，对应 4 份 Vitest spec（`catalog.spec.ts` 11、`chain.spec.ts` 8、`filename.spec.ts` 2、`json.spec.ts` 10）合计 **`31/31`** 通过、`0` 跳过。
- **阶段定位**：**R4-A 收官片**（完成 `R4-A · 核心底座与协议叶子` 全部 3 项计划 `043`–`045`），交付流式相邻版本迁移链、物理 Codec 目录与恢复入口，交接 `R4-B`（`packages/llm/llm` / `session-projection` / `session`）。

## 交付范围

- **纯 Auto 包 `packages/session/session-format/`**（[`pac.at`](../../packages/session/session-format/pac.at)）：
  - [`src/types.at`](../../packages/session/session-format/src/types.at)：Header、Event、Artifact、Migration、Chain、Codec、Decoder、CurrentEncoder、EventRun、Stream 与 Restore 全套结构契约。
  - [`src/error.at`](../../packages/session/session-format/src/error.at)：继承 `Error` 原型链的 `SessionFormatError` 与子类型 `SessionFormatUnsupportedMigrationError`（含 `{ cause }` 保留）。
  - [`src/json.at`](../../packages/session/session-format/src/json.at)：`is_session_format_json_object`、无 `-0` 安全整数/计数/版本校验、`inspect_session_format_version`，以及通过 `util_values.index` 深度快照并冻结的 `snapshot_session_format_json` 与 `snapshot_session_format_header`。
  - [`src/filename.at`](../../packages/session/session-format/src/filename.at)：`session_format_log_filename` 与 `parse_session_format_log_filename`（`i64` 安全整数上限 `9007199254740991i64` 与 `.v0`/`.v01`/压缩后缀严格拒绝）。
  - [`src/context.at`](../../packages/session/session-format/src/context.at)：`SessionFormatEventCollector`（支持数组及 `[Symbol.iterator]` 迭代器的流式 `emitEvent`/`emitRun` 展开）。
  - [`src/chain.at`](../../packages/session/session-format/src/chain.at)：`define_session_format_migration`、`create_session_format_chain`、双向头校验与多跳逆序流式迁移管线（含 `decoded`/`transformed`、`headerInheritedEventCount` 一致性与拒绝原因包装）。
  - [`src/catalog.at`](../../packages/session/session-format/src/catalog.at)：`create_session_format_catalog`（Codec 完备性检查、4 态无行读 `readHeader`、当前/迁移两路 `createRestore` 与 `'current'`/`'transformed'` 验证分流、`encodeCurrentHeader` 及绑定 `this` 的 `encodeCurrentEvent`）。
  - [`src/index.at`](../../packages/session/session-format/src/index.at)：7 模块统一重导出桶。
- **验证基建补充**：在 [`tools/dsh/verify.py`](../../tools/dsh/verify.py) 新增 `PlanSpec.ts_typeprobe_exact_optional`（仅对 `PLAN-045` 启用，匹配上游 `tsconfig.base.json` `exactOptionalPropertyTypes: true`），补充 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."045"]`）、8 份 TOML 映射（37 符号）、[`tools/dsh/probes/session-format{,-types}.ts`](../../tools/dsh/probes/session-format.ts)、[`packages/session/session-format/tests/session_format.spec.at`](../../packages/session/session-format/tests/session_format.spec.at) 与 [`tests/test_dsh_045_session_format.py`](../../tests/test_dsh_045_session_format.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | `catalog.spec.ts`（11）、`chain.spec.ts`（8）、`filename.spec.ts`（2）、`json.spec.ts`（10） | **`31/31` 通过、`0` 失败、`0` 跳过** |
| **双端行为对照（TS RC vs Auto A2R）** | [`session-format.ts`](../../tools/dsh/probes/session-format.ts) vs [`session_format.spec.at`](../../packages/session/session-format/tests/session_format.spec.at) | **`compare 045` PASS：`auto_cases=4, traces=8, first_diff=null`**（`exits.type_probe=0`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=988c6268a11bee0f`） |
| **来源、单测、变异与负控** | [`test_dsh_045_session_format.py`](../../tests/test_dsh_045_session_format.py)、`wt-guard` | `check-source 045` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=37`）；全套 `unittest` **`3/3 OK`**（含 `.v0`、`-0`、非相邻版本与 `'transformed'` 拒绝失配 4 项语义变异与锁/桶越权检查）；零 `.rs`/`use.rs`/`extern "C"`、`wt-guard` `clean` |
| **跨期回归** | `036`、`044`、`011` | `compare 036`（`102/102` + `8` traces）、`compare 044`（`37/37` + `8` traces）与 `tests/test_dsh_011_verify_contract.py`（`4/4 OK`）全部通过 |

## 里程碑交接（R4-A 收官 -> R4-B）

- `R4-A · 核心底座与协议叶子`（`PLAN-043` / `PLAN-044` / `PLAN-045`）全部通过独立复审并落地 `main`，正式进入 **`R4-B`（`packages/llm/llm`、`system-prompt`、`session-projection`、`session` 与 V0–V4 格式迁移）**。

## 提交记录（`plan-045-dev`）

| 提交 | 内容 |
|---|---|
| `632ff5e` | `feat(dsh): port @deepseek-ai/dsh-session-format (PLAN-045)`（独立复审 `blocking_findings: 0` 通过） |
| 收尾文档提交 | T-06 独立复审报告（[`045-dsh-session-format.md`](../reviews/045-dsh-session-format.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/045-dsh-session-format.md`](../plans/archived/045-dsh-session-format.md) |
