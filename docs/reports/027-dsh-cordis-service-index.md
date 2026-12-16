# PLAN-027 交付报告 · Cordis Service 基类、包桶入口与 R2-C 跨包签收

> 2026-12-17。[归档 Plan](../plans/archived/027-dsh-cordis-service-index.md) · [独立复审](../reviews/027-dsh-cordis-service-index.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-c--cordis-核心运行时与服务模型) · [service 映射](../../upstream/maps/vendor/cordis/src/service.toml) · [index 映射](../../upstream/maps/vendor/cordis/src/index.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `vendor/cordis/src/service.ts`（blob `dc5742f8c22d338e6aee874b5bca51b3e3031165`，115 行）
  - `vendor/cordis/src/index.ts`（blob `5c27008b44d50b8319ab3828ba02bd94adc5aa16`，16 行）
- **上游依赖与 R2-C 收官边界**：依赖 `010`（`@deepseek-ai/cosmokit`）、`024`（`utils.ts`）、`025`（`context`/`reflect`/`events`/`logger`）与 `026`（`fiber`/`registry`）。`index.ts` 作为 `@deepseek-ai/cordis` 包桶重导出 `context`、`events`、`fiber`、`logger`、`registry`、`service` 与 `utils`（明确不重导出 `reflect.ts`），至此 `vendor/cordis/src/` 全部 9 个源模块完成纯 Auto 移植与实测签收，`R2` 基础设施阶段全部收口并交接 `R3`（`loader`/`include`）。

## 交付范围

- **`Service` 基类与类插件构造原型继承（[`vendor/cordis/src/service.at`](../../vendor/cordis/src/service.at)、[`runtime.at`](../../vendor/cordis/src/runtime.at)）**：
  - 在 `runtime.at` `fiber_execute_runner` 中为 `is_constructor(cb)` 实例化补齐 `cb.prototype` 原型链绑定（`JsVal.of_object_with_proto(cb_proto)`），确保 `ctx.plugin(SubService, cfg)` 正确继承 `[symbols.invoke]` / `[symbols.check]` / `[symbols.filter]` / `[symbols.extend]` / `[symbols.resolveConfig]` / `[symbols.init]`。
  - 在 `service.at` 落地 `Service`（7 项静态符号访问器、`prototype_js`、`ctor_js`、`construct` 含 `static provide` 回退与 `[symbols.invoke]` 可调用 `join_prototype(..., Function.prototype)` + `create_callable` 分支、`[symbols.tracker]` 与 `ctx.reflect.provide`、`filter_context`、`extend_instance`、`resolve_config_for` 逆序遍历 `Context.intercept` 原型链并优先 `Config.merge`、`has_instance` 含代理构造链解包，以及 `define_subclass`）；严守纯 Auto（零 `use.rs`、零 `extern "C"`、全部 Cosmokit 导入经 `cosmokit.index.*`）。
- **纯 `pub use` 包桶入口（[`vendor/cordis/src/index.at`](../../vendor/cordis/src/index.at)）**：
  - 零局部 `pub fn`/`type`/`const`/`spec`/`enum`，纯 `pub use` 重导出 `context`/`events`/`fiber`/`logger`/`registry`/`service`/`utils` 共 28 项运行时符号及伴随类型/辅助绑定（明确排除 `reflect`）。
- **验证基础设施泛化与全套校验（[`tools/dsh/verify.py`](../../tools/dsh/verify.py)、[`upstream/dsh.lock`](../../upstream/dsh.lock)、[`upstream/maps/vendor/cordis/src/`](../../upstream/maps/vendor/cordis/src/)）**：
  - 泛化 `verify_barrel_reexports`：按 `leaf_cfg["source"]` 父目录动态解析包源目录（不再硬编码 `vendor/cosmokit/src`），支持查找 `scc_peer_sources` 与识别子门面 `pub use` 重导出，兼容 `PLAN-010` 与 `PLAN-027`；注册 `PLAN_SPECS["027"]` 与 `[leaves."027"]`（含 `service.ts` `scc_peer_sources`）。
  - 落地 [`cordis-service-index.ts`](../../tools/dsh/probes/cordis-service-index.ts)、[`cordis-service-index-types.ts`](../../tools/dsh/probes/cordis-service-index-types.ts)、[`service_index.spec.at`](../../vendor/cordis/tests/service_index.spec.at) 与 [`tests/test_dsh_027_cordis_service_index.py`](../../tests/test_dsh_027_cordis_service_index.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **双端行为对照（TS RC vs Auto A2R）** | [`tools/dsh/probes/cordis-service-index.ts`](../../tools/dsh/probes/cordis-service-index.ts) vs [`vendor/cordis/tests/service_index.spec.at`](../../vendor/cordis/tests/service_index.spec.at) | **`compare 027` `auto_cases=4, traces=8, first_diff=null`**（`type_probe=0`, `engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=421003f302a9e5fb` / 复审重放 `5c2cc7014432c806`）；覆盖 V-01 `Service` 注册/`provide` 回退/`check` 门控与类插件退出清退、V-02 可调用服务与 `extend`/`filter` 隔离、V-03 `resolveConfig` 拦截链合并/`Config.merge` 与 `hasInstance` 代理链解包、V-04 包桶 28 项导出/排除 `reflect` 与跨包端到端应用流 |
| **单端对照（`check-source` / `tsc` / Auto `cordis.index.*` / 变异负控 / 外部包）** | [`tools/dsh/probes/cordis-service-index-types.ts`](../../tools/dsh/probes/cordis-service-index-types.ts)、[`tests/test_dsh_027_cordis_service_index.py`](../../tests/test_dsh_027_cordis_service_index.py)、`T-06` `$env:TEMP` 外部消费者 | `check-source 027` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=37`, `peer_checks=1`）；`test_dsh_027_cordis_service_index.py` **`4/4 OK`**（`435.805s`，含 3 项 `check-source` 负控、`tsc`/Auto 仅经 `cordis.index.*` 跨包正反例及 4 项变异负控）；`T-06` `$env:TEMP` 独立消费者编译运行通过（`REV027_CONSUMER_OK\|demo\|1 value:0`, `engine="a2r"`, `legacy_dispatches=0`） |
| **全量回归（R2-B + R2-C 全盘）** | `check-source` & `compare` `010`/`024`/`025`/`026`/`027`、`test_dsh_011_verify_contract.py` | `010`（`symbols=41`, `traces=4`）、`024`（`symbols=12`, `traces=8`）、`025`（`symbols=23`, `traces=8`）、`026`（`vitest=12/12`, `traces=8`）、`027`（`symbols=37`, `traces=8`）全部 PASS；`test_dsh_011` **`4/4 OK`** |

## 提交记录（`plan-027-dev`）

| 提交 | 内容 |
|---|---|
| `bb82cc1` | `feat(dsh): PLAN-027 Cordis Service base class & package barrel index (8 traces)`（13 files, +2820/-11；T-06 复审绑定基线 `bb82cc154e2c04f9fed799da9d7f031abbe756a5`） |
| 收尾文档提交 | `T-06` 独立复审报告（[`027-dsh-cordis-service-index.md`](../reviews/027-dsh-cordis-service-index.md)，`blocking_findings: 0`）、本交付报告、`docs/designs/014-native-harness.md` SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/027-dsh-cordis-service-index.md`](../plans/archived/027-dsh-cordis-service-index.md) |

## R2 收官总结与下步交接（R3）

- **R2（`R2-A` + `R2-B` + `R2-C`）已全部收官**：
  - `R2-A`（`PLAN-011`～`017`）：强化 `verify.py` 来源/迹线契约与 `cosmokit` / `timer` / `logger-console` 纯 Auto 运行时基座。
  - `R2-B`（`PLAN-018`～`023`）：完成 `@deepseek-ai/schemastery`（5 文件 + 桶）与 `packages/settings/settings/src/redact.ts` 脱敏核心（闭环 `scripts/volatile-config.spec.ts` 全 17/17）。
  - `R2-C`（`PLAN-024`～`027`）：完成 `@deepseek-ai/cordis` 全 9 个源码模块（`utils`、`context`/`reflect`/`events`/`logger`、`fiber`/`registry`、`service`/`index`），闭合 6 文件核心 SCC，跑通冻结上游 `cordis-core-lifecycle.spec.ts` 12/12 Vitest 与双端全量轨迹/跨包正反例。
- **交接 R3（`vendor/loader`、`vendor/cordis-plugin-include` 等上层加载与插件包）**：下游包可直接通过 `pac.at` 声明 `cosmokit`（经 `cosmokit.index.*`）与 `cordis`（经 `cordis.index.*`）进行纯 Auto 原生装配与构造。
