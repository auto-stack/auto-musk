# PLAN-044 交付报告 · Typert 协议与远程资源描述（`@deepseek-ai/dsh-typert-protocol`）

> 2026-12-18。[归档 Plan](../plans/archived/044-dsh-typert-protocol.md) · [独立复审](../reviews/044-dsh-typert-protocol.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r4-a--核心底座与协议叶子)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-typert-protocol` 全部 8 份源文件，对应 4 份单元 Vitest spec（`protocol.spec.ts` 19 含 `it.each` 4 项 + `owned-value.spec.ts` 2 + `remote-access.spec.ts` 8 + `remote-info.spec.ts` 8）合计 **`37/37`** 通过、`0` 跳过（`built-runtime.e2e.ts` 为产物 E2E 独立除外）。
- **阶段定位**：**R4-A 第二片**，在 `043` 核心叶子基础上交付 Typert 远程调用契约、装饰器元数据描述符、无损 JSON 校验、`OwnedValue`/`Principal`/`RemoteError` 与惰性 `RemoteInfo`/`NamedInput`/`ResultValue` 解析底座。

## 交付范围

- **纯 Auto 包 `packages/typert/protocol/`**（[`pac.at`](../../packages/typert/protocol/pac.at)）：
  - [`src/json_value.at`](../../packages/typert/protocol/src/json_value.at)：`is_remote_json_value`、`is_remote_uplink_item`（区分 `-0`/`NaN`/`±Infinity`/稀疏数组/非枚举属性/Symbol 键/自定义原型/内置对象/`Date`/`RegExp`/引用环，放行 `null`-proto、标准数组与 DAG）。
  - [`src/owned_value.at`](../../packages/typert/protocol/src/owned_value.at)：`typert_owned_value_symbol`（`Symbol.for('dsh.typert.owned-value')`）、单次幂等清理的 `typert_owned_value` 与 `is_typert_owned_value`。
  - [`src/principal.at`](../../packages/typert/protocol/src/principal.at)：`principal_of`（owner/缺失返回 `undefined`，非 owner 原样返回）。
  - [`src/remote_access.at`](../../packages/typert/protocol/src/remote_access.at) & [`src/types.at`](../../packages/typert/protocol/src/types.at)：`RemoteAccessGlobalResource`/`RemoteAccessEntityResource`、全部 74 项上游类型中关键契约结构体与 `dsh_brand.index` 衔接。
  - [`src/remote_error.at`](../../packages/typert/protocol/src/remote_error.at)：继承 `Error` 原型的 `RemoteError`（`isDSHRemoteError: true`、`code`、`details`、`cause`）与跨 realm 结构化识别 `remote_error_of`。
  - [`src/remote_info.at`](../../packages/typert/protocol/src/remote_info.at)：通过 2 字段 `RemoteInfoProxyHandler` / `RemoteInfoCallable` 交付惰性 `create_typert_remote_info`、`NamedInput`（`strict: false` 与 `strict: true` 独立缓存与 `zod.strictObject` / JSON Schema 惰性投影）、`ResultValue` 及 `is_typert_remote_method`。
  - [`src/index.at`](../../packages/typert/protocol/src/index.at)：`is_typert_remote_segment`、`bind_typert_remote`（在 root Cordis `Reflect` 幂等挂接 `ctx.invocation` 访问器）、`TypertRemoteService`、`Remote`/`RemoteScope`/`remote_methods`（经 `cosmokit.index.define_data_descriptor` 写入不可枚举可配置不可写描述符，幂等合并与冲突抛错）及全桶导出。
- **Cosmokit 窄补充**：在 [`vendor/cosmokit/src/index.at`](../../vendor/cosmokit/src/index.at) 重导出既有 `misc.define_data_descriptor`（同步登记于 [`vendor/cosmokit/src/index.toml`](../../upstream/maps/vendor/cosmokit/src/index.toml) `[auto_only_helpers]`，`compare 010` 回归通过）。
- **验证基建与对照产物**：[`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."044"]`）、8 份 TOML 映射（45 符号）、[`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["044"]`）、[`tools/dsh/probes/typert-protocol{,-types}.ts`](../../tools/dsh/probes/typert-protocol.ts)、[`packages/typert/protocol/tests/typert_protocol.spec.at`](../../packages/typert/protocol/tests/typert_protocol.spec.at) 与 [`tests/test_dsh_044_typert_protocol.py`](../../tests/test_dsh_044_typert_protocol.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | `protocol.spec.ts`（19）、`owned-value.spec.ts`（2）、`remote-access.spec.ts`（8）、`remote-info.spec.ts`（8） | **`37/37` 通过、`0` 失败、`0` 跳过** |
| **双端行为对照（TS RC vs Auto A2R）** | [`typert-protocol.ts`](../../tools/dsh/probes/typert-protocol.ts) vs [`typert_protocol.spec.at`](../../packages/typert/protocol/tests/typert_protocol.spec.at) | **`compare 044` PASS：`auto_cases=4, traces=8, first_diff=null`**（`exits.type_probe=0`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=8496059b8aa0d2ad`） |
| **来源、单测、变异与负控** | [`test_dsh_044_typert_protocol.py`](../../tests/test_dsh_044_typert_protocol.py)、`wt-guard` | `check-source 044` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=45`）；全套 `unittest` **`3/3 OK`**（含 `-0`、owner 泄露、`enumerable: true` 与 strict 缓存失灵 4 项语义变异与锁/桶越权检查）；零 `.rs`/`use.rs`/`extern "C"`、`wt-guard` `clean` |
| **跨期回归** | `010`、`027`、`043`、`011` | `compare 010`（`4` traces）、`compare 027`（`8` traces）、`compare 043`（`60/60` + `8` traces）与 `tests/test_dsh_011_verify_contract.py`（`4/4 OK`）全部通过 |

## 里程碑交接（R4-A 推进）

- 本片完成 `@deepseek-ai/dsh-typert-protocol` 全 8 文件纯 Auto 交付，交接 R4-A 下一片 **`PLAN-045`（`packages/session/session-format` 8 文件）**。

## 提交记录（`plan-044-dev`）

| 提交 | 内容 |
|---|---|
| `a01b617` | `feat(dsh): port @deepseek-ai/dsh-typert-protocol (PLAN-044)`（独立复审 `blocking_findings: 0` 通过） |
| 收尾文档提交 | T-06 独立复审报告（[`044-dsh-typert-protocol.md`](../reviews/044-dsh-typert-protocol.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/044-dsh-typert-protocol.md`](../plans/archived/044-dsh-typert-protocol.md) |
