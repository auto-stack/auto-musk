# PLAN-036 交付报告 · 启动前置值与流式 JSON 解析工具包（`@deepseek-ai/dsh-util-values`）

> 2026-12-18。[归档 Plan](../plans/archived/036-dsh-util-values.md) · [独立复审](../reviews/036-dsh-util-values.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-b--启动装配命令行与设置cmdline--app-boot--config-editor--settings)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `@deepseek-ai/dsh-util-values`：`packages/util/values/src/index.ts`（blob `b6488245de8b41004e335e1c276c7780d82f3dc9`，271 行；伴随单测 `weak-map-with-values.spec.ts` 3 项，blob `165f03981557536187c4b41e65692ff66d9836a3`）
  - 流式解析同伴源：`packages/util/values/src/partial-json.ts`（blob `2fd6f7867eed136d7ca3ee558622c435995b4bd0`，666 行；伴随单测 `partial-json.spec.ts` 99 项，blob `94116b4c89cdab45dafd0e5d880771e7d9c431f0`）
- **阶段定位**：**R3-B 第四片**（衔接 `PLAN-010`/`022`/`027`），为 `settings` 等上层包提供无损 JSON 校验/快照/深比较/深冻结、`WeakMapWithValues` 与流式参数递增视图 `PartialArguments`。

## 交付范围

- **纯 Auto `packages/util/values/`（[`pac.at`](../../packages/util/values/pac.at)、[`src/core.at`](../../packages/util/values/src/core.at)、[`src/partial_json.at`](../../packages/util/values/src/partial_json.at)、[`src/index.at`](../../packages/util/values/src/index.at)）**：
  - 通过 `core.at` → `partial_json.at` → 纯 `pub use` 汇总桶 `index.at` 消除原 `index.ts` ↔ `partial-json.ts` 同包 2 文件循环导入。
  - `src/core.at` 实现并导出 7 项符号：`JsonValue`、`assert_never`、`snapshot_json_value`、`is_json_value`、`deep_equal_json`、`deep_freeze`（跳过活跃 `AbortSignal`）与 `WeakMapWithValues`（弱身份键查询 + 插入序值集合）。
  - `src/partial_json.at` 实现并导出 2 项符号：`LengthReadOptions` 与 `PartialArguments`（含按 UTF-16 码元分片存储、懒扫描、嵌套对象/数组栈、`\"`/`\\`/`\/`/`\b`/`\f`/`\n`/`\r`/`\t`/`\uXXXX` 跨分片解码、`string_length`/`string_exceeds`/`text`/`text_prefix`/`value`/`has_key`/`complete`/`closed`/`keys`/`refresh`/`settle`/`from_text`/`from_object`/`empty`/`invalid`/`is_sealed`）。
- **前置跨包修复（`vendor/schemastery/src/index.at`）**：
  - 修复 `json_stringify_str` 对 UTF-16 代理对直接逐 unit 转 `char.from_codepoint` 引发的 `InvalidScalar` 陷阱，支持高低代理对合成与孤立代理小写 `\uXXXX` 转义，并通过 `compare 022` 全量回归验证。
- **验证基建与对照产物**：扩展 [`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["036"]` 与 `scc_shared_targets` 纯桶导出适配）、更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."036"]` 含 `scc_shared_targets` 与 1 条 peer）、新增 2 份 TOML 映射（[`index.toml`](../../upstream/maps/packages/util/values/src/index.toml)、[`partial-json.toml`](../../upstream/maps/packages/util/values/src/partial-json.toml)）、[`tools/dsh/probes/util-values.ts`](../../tools/dsh/probes/util-values.ts)、[`tools/dsh/probes/util-values-types.ts`](../../tools/dsh/probes/util-values-types.ts)、[`packages/util/values/tests/util_values.spec.at`](../../packages/util/values/tests/util_values.spec.at) 与 [`tests/test_dsh_036_util_values.py`](../../tests/test_dsh_036_util_values.py)。全仓库零原生绑定，跨包 `use` 仅经 `<pkg>.index.*`。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | `weak-map-with-values.spec.ts`（3）+ `partial-json.spec.ts`（99） | **`vitest = 102/102` passed（`0` pending）**（未移植 RC 之后新增的 `hasPlainPrototype`/`browser-user-agent.ts`） |
| **双端行为对照（TS RC vs Auto A2R）** | [`util-values.ts`](../../tools/dsh/probes/util-values.ts) vs [`util_values.spec.at`](../../packages/util/values/tests/util_values.spec.at) | **`compare 036` `auto_cases=4, traces=8, first_diff=null`**（`exits.type_probe=0`、`engine="a2r"`、`legacy_dispatches=0`、复审 `bin_sha256=3ca7115e19a8c9ba`） |
| **来源、单测、变异与跨包消费** | [`test_dsh_036_util_values.py`](../../tests/test_dsh_036_util_values.py)、`wt-guard` | `check-source 036` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9`）；全套 `unittest` **`4/4 OK`**（`638.785s`；含来源/桶绕过负控、4 项语义变异负控、`tsc` 正反探针与 `util_values.index.*` 跨包消费正反例）；`packages/util/**/*.at` 零禁止项、`wt-guard` `clean` |
| **跨期回归（V-05）** | `010`、`022`、`027`、`035`、`011` | `compare 010`（`4` traces）、`compare 022`（`17/17` Vitest + `7` traces）、`compare 027`（`8` traces）、`compare 035`（`51/51` Vitest + `8` traces）与 `test_dsh_011_verify_contract.py`（`4/4 OK`，`100.053s`）全部通过 |

## 提交记录（`plan-036-dev`）

| 提交 | 内容 |
|---|---|
| `2f0ca0a` | `plan-036: implement @deepseek-ai/dsh-util-values in pure Auto`（首轮独立复审通过 `blocking_findings: 0`） |
| 收尾文档提交 | T-06 独立复审报告（[`036-dsh-util-values.md`](../reviews/036-dsh-util-values.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1 SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/036-dsh-util-values.md`](../plans/archived/036-dsh-util-values.md) |
