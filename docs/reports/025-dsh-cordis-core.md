# PLAN-025 交付报告 · Cordis 运行时核（上）：Context、Reflect、Events 与 Logger

> 2026-12-17。[归档 Plan](../plans/archived/025-dsh-cordis-core.md) · [独立复审](../reviews/025-dsh-cordis-core.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-c--cordis-核心运行时与服务模型) · [context 映射](../../upstream/maps/vendor/cordis/src/context.toml) · [reflect 映射](../../upstream/maps/vendor/cordis/src/reflect.toml) · [events 映射](../../upstream/maps/vendor/cordis/src/events.toml) · [logger 映射](../../upstream/maps/vendor/cordis/src/logger.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `vendor/cordis/src/context.ts`（blob `b7dcf44ff6003f5443fa6e117ebdc623ae13f8ec`，137 行）
  - `vendor/cordis/src/reflect.ts`（blob `89123616a0cb99c8f97b312d76340f797cbe2d1f`，439 行）
  - `vendor/cordis/src/events.ts`（blob `9e7b6a6633bd661309968cc7743754d16965f62c`，374 行）
  - `vendor/cordis/src/logger.ts`（blob `0dc97c16b35351fa7e811515e7e28ab45144962`，244 行）
- **上游依赖与 SCC 边界**：主叶（`context.ts`）与 3 个对等模块（`reflect.ts`、`events.ts`、`logger.ts`）以及尚待 `PLAN-026` 移植的 `fiber.ts` / `registry.ts` 在上游构成强连通分量（SCC）。运行时依赖 `@deepseek-ai/cosmokit`（`010`）与 `./utils.ts`（`024`）；`fiber.ts` 与 `registry.ts` 声明为 `scc_deferred_sources`。

## 交付范围

- **无环共享运行时核与 4 个公开门面（[`vendor/cordis/src/runtime.at`](../../vendor/cordis/src/runtime.at)、[`context.at`](../../vendor/cordis/src/context.at)、[`reflect.at`](../../vendor/cordis/src/reflect.at)、[`events.at`](../../vendor/cordis/src/events.at)、[`logger.at`](../../vendor/cordis/src/logger.at)）**：
  - 严守纯 Auto 实现与桶导入边界：共 26 条 `use cosmokit...` 语句全部通过 `cosmokit.index.*` 点路径导入，零 `use.rs`、零 `extern "C"`、零 junction/symlink。
  - **Context**：`Context` 根实例化（构造末尾清空 root `fiber._disposables`）、跨领域品牌检测（`context_is` / `[Symbol.for('cordis.is')]`）、`extend(meta)`（保留 own `symbols.shadow`）、`isolate(name, label)` 与 `intercept(name, config)`（原型链合并 + 祖先隔离继承）。
  - **Reflect**：扩展 [`utils.at`](../../vendor/cordis/src/utils.at) 新增 `PROXY_CUSTOM` / `JsProxyHandler` / `create_proxy`；落地 `ReflectService`、`Property`、`Impl`、`isSpecialProperty`（symbol/`prototype`/`then`/前导 `_`/规范 `parseInt` 整数键，严格排除前导 `'0'` 如 `"01"`/`"+1"`/`"1.5"`）、`Proxy` handler（`get`/`set`/`has` 与 `enhance_access_error`）、`provide`/`notify`/`accessor`/`mixin`（数组与重命名映射）/ `trace` / `bind`。
  - **Events**：`EventsService`、`is_bailed`（严格匹配 `!== null && !== false && !== undefined`；保留 `0`/`""`/`NaN` 为 truthy bail）、`_resolve`（含 `null` receiver、symbol 事件名、`internal/dispatch`、过滤链与快照拷贝）、5 种派发模式（`emit`/`bail`/`waterfall` [含重复 `next()` 抛 `Error('next() called multiple times')`]/`serial`/`parallel` [含多拒绝汇入 `AggregateError`]）、`on`/`once` 注销与内置 `internal/listener` / `internal/update` / `internal/config` 监听（并修复 `events_serial` / `events_parallel` 中 `try/catch` 内早退与 `CombinedDisposeFn` 同步 `undefined` 返回语义）。
  - **Logger**：`LoggerLevel`（`ERROR`/`WARN`/`INFO`/`DEBUG`）、`c16`（6 项）/ `c256`（75 项）、`Logger.code` 32-bit 哈希、`Logger.color`、`Logger.format`（`%s`/`%d`/`%i`/`%f`/`%o`/`%O`/`%c`/`%C`/`%%`/未知占位符/额外参数/`10240` 行截断/`Error` 首参）、`_method`（`Error.cause` 双条记录与 `AggregateError` 子错展开）以及 `LoggerService`（`bufferSize = 1000` 环形缓冲、`exporter` 与祖先 `intercept['logger']` 合并）。
- **验证基础设施与映射（[`tools/dsh/verify.py`](../../tools/dsh/verify.py)、[`upstream/dsh.lock`](../../upstream/dsh.lock)、[`upstream/maps/vendor/cordis/src/`](../../upstream/maps/vendor/cordis/src/)）**：
  - 扩展 `verify.py` 的 `check_source` 支持 `scc_peer_sources`、`scc_deferred_sources`、`scc_shared_targets`、`covered_sources` / `covered_source_count` 与门面 `pub use` 符号核验，同时保持既有 `unique_sources` / `unique_source_count` 向后兼容（13/16 拆分）；注册 `PLAN_SPECS["025"]` 与 `[leaves."025"]`。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **新增双端探针（TS RC vs Auto A2R）** | [`tools/dsh/probes/cordis-core.ts`](../../tools/dsh/probes/cordis-core.ts) vs [`vendor/cordis/tests/core.spec.at`](../../vendor/cordis/tests/core.spec.at) | **`compare 025` `auto_cases=4, traces=8, first_diff=null`**（`vitest=skip(probe)`, `type_probe=0`, `engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=7f187125b3810333` / 复审重放 `e81e3209d3bdb50b`）；覆盖 `Context` 品牌/隔离/拦截、`Reflect` 特殊键/`provide`/`accessor`/`mixin`/`trace`/`bind`、`Events` `isBailed`/5 种派发/`AggregateError`/`once`、`Logger` 调色板/格式化/`Error.cause`/`AggregateError`/环形缓冲与拦截 |
| **单端对照（`check-source` / `tsc` / Auto 跨包 / 变异负控 / 外部包）** | [`tools/dsh/probes/cordis-core-types.ts`](../../tools/dsh/probes/cordis-core-types.ts)、[`tests/test_dsh_025_cordis_core.py`](../../tests/test_dsh_025_cordis_core.py)、`T-06` `$env:TEMP` 外部消费者 | `check-source 025` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=23 unique_source_count=13 covered_source_count=16`）；`test_dsh_025_cordis_core.py` **`4/4 OK`**（`check-source` 1 正 + 3 负；`tsc` 1 正 + 1 负；Auto 跨包 1 正 + 1 负；4 项变异负控全触发失败）；`T-06` `$env:TEMP` 独立消费者编译运行通过（`SMOKE_025_OK\|2\|93\|1 value:0`, `engine="a2r"`, `legacy_dispatches=0`） |
| **回归验收（CosmoKit / Utils / Verify 合同）** | `check-source` & `compare` `010`/`024`、`test_dsh_011_verify_contract.py`、`test_dsh_024_cordis_utils.py` | `010`（`symbols=41`, `auto_cases=4, traces=4`）、`024`（`symbols=12`, `auto_cases=4, traces=8`）全部 PASS；`test_dsh_011_verify_contract.py` **`4/4 OK`**；`test_dsh_024_cordis_utils.py` **`4/4 OK`** |

## 提交记录（`plan-025-dev`）

| 提交 | 内容 |
|---|---|
| `b8e3a8e` | `feat(cordis): port context, reflect, events, logger core (PLAN-025)`（18 files, +6962/-8；T-06 复审绑定基线 `b8e3a8e68e955c80adf11581323a0aebfcfe76c9`） |
| 收尾文档提交 | `T-06` 独立复审报告（[`025-dsh-cordis-core.md`](../reviews/025-dsh-cordis-core.md)，`blocking_findings: 0`）、本交付报告、`docs/designs/014-native-harness.md` SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/025-dsh-cordis-core.md`](../plans/archived/025-dsh-cordis-core.md) |

## 下步交接（`PLAN-026`）

- 进入 R2-C 第三片 **`PLAN-026` · Cordis 运行时核（下）：Fiber 异步生命周期机与 Registry**：基于 `runtime.at` 补齐 `vendor/cordis/src/fiber.ts` 与 `registry.ts` 的 `PENDING`/`LOADING`/`ACTIVE`/`FAILED`/`UNLOADING`/`DISPOSED` 确定性调度、合并更新与清退序，闭合 6 文件 SCC 与上游 `cordis-core-lifecycle.spec.ts` 13 项用例（并将 `dsh.lock` `025` 中 `scc_deferred_sources` 逐项收敛）。
