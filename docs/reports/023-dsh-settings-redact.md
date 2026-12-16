# PLAN-023 交付报告 · 配置脱敏与 Schemastery 跨包签收

> 2026-12-16。[归档 Plan](../plans/archived/023-dsh-settings-redact.md) · [独立复审](../reviews/023-dsh-settings-redact.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-b--schemastery-与首个跨包配置消费者) · [redact 映射](../../upstream/maps/packages/settings/settings/src/redact.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）；源文件 `packages/settings/settings/src/redact.ts`（blob `981e6731940b259c90125abca69b0cd262f3842b`）、包清单 `packages/settings/settings/package.json`（blob `79548432757e3adb07baedf3bbc7c3d689783950`）；原测试基线：`packages/settings/settings/tests/redact.spec.ts`（blob `60e732adf56b03f0ce88427498f85c683eb6a946`，9 项通过 `../src/index.ts` 导入）与 `scripts/volatile-config.spec.ts`（blob `75d2a5f1f60df22d26f7b74b82c318be31cdb170`，17 项，其中第 67 行直接导入 `redact.ts`）。

## 交付范围

- **Settings 脱敏实现与包边界（[`packages/settings/settings/pac.at`](../../packages/settings/settings/pac.at) / [`src/redact.at`](../../packages/settings/settings/src/redact.at) / [`src/index.at`](../../packages/settings/settings/src/index.at)）**：
  - 仅通过 `cosmokit.index.*` 与 `schemastery.index.*` 桶导出消费（零 `use.rs`、零 `extern "C"`、无任何 junction/symlink）。
  - 实现 `SchemaNode`、`RedactedSecret`、`RedactedValue`、`is_record`、`walk`、`redact_secrets_node` 与 `redact_secrets`：`meta.role === 'secret'` 优先覆盖整棵子树；`set` 严格以 `value !== undefined` 判定（区分 `null`/`false`/`""`/`0` 与 `undefined`/缺键）；`object` 保留未知键并遍历全部已声明键位（`source === undefined` 且无可写键时返回原值）；`dict`/`array` 仅遍历已有条目（数组下标转为字符串）；缺失关系映射与错误容器透传返回；`union`/`intersect` 顺序逐支折叠、`transform` 透入 `inner`；结果按 `JSON.stringify(path)` 去重保持首序并取 `OR` 合并 `set`，防止 `["a.b"]` 与 `["a", "b"]` 碰撞；全程零就地变更输入。
  - `src/index.at` 作为最小脱敏桶重导出 `SchemaNode`/`RedactedSecret`/`RedactedValue`/`is_record`/`redact_secrets_node`/`redact_secrets`；其余 `SettingsForms`/`SettingsConflictError`/`plainConfig`/`projectForm`/`volatileForm` 等依赖 Cordis/Loader/YAML 的运行时成员显式登记在 `redact.toml` `deferred_barrel_runtime`。
- **闭合 17 项 `scripts/volatile-config.spec.ts` 归属与账本更新**：
  - 更新 [`volatile.toml`](../../upstream/maps/vendor/cosmokit/src/volatile.toml)、[`types.toml`](../../upstream/maps/vendor/cosmokit/src/types.toml) 与 [`index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml)，实现 `1 + 2 + 13 + 1 + 0 == 17` 零重复计数闭合（line 121 归 004、line 99/133 归 009、13 项归 022、line 67 由 022 `role` 与 023 `redactSecrets` 共担，`remaining_upstream_tests = 0`）。
  - 同步更新 `test_dsh_010`/`011`/`017` 中随 `[leaves."023"]` 新增及 `remaining_upstream_tests` 归零而应动的历史硬编码总数断言。
- **验证驱动增强（[`tools/dsh/verify.py`](../../tools/dsh/verify.py)）**：
  - 注册 `PLAN_SPECS["023"]`，并在 `auto_pac_deps` 暂存逻辑加入 `use_rel_layout` 镜像分支，使多级相对依赖（`packages/settings/settings/pac.at` 引用 `../../../vendor/*`）在沙箱临时构建目录无需改写或链接即可原样解析。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **新增双端探针（TS RC vs Auto A2R）** | `tools/dsh/probes/settings-redact.ts` vs `packages/settings/settings/tests/settings-redact.spec.at` | **`compare 023` `auto_cases=4, traces=5, first_diff=null`**（`type_probe=0`, `engine="a2r"`, `legacy_dispatches=0`）；双端同时验证直接导出（`redact.ts` / `settings.redact`）与包桶重导出（`@deepseek-ai/dsh-settings` / `settings.index`）并覆盖第 67 行 `toJSON` 往返 |
| **上游 `vitest` 报告一（独立）** | 冻结 RC `packages/settings/settings/tests/redact.spec.ts` | **`vitest=9/9` passed（0 pending）** |
| **上游 `vitest` 报告二（独立分列，无重名）** | 冻结 RC `scripts/volatile-config.spec.ts`（`compare 022` 分报告） | **`vitest=17/17` passed（0 pending）**，与 `9` 项 `redact.spec.ts` 案名零交集（`9 + 17 = 26` 独立全名），第 67 行（`retains ordinary fields and secret traversal in serialized schemas`）两端闭环 |
| **单端对照（类型、负控与外部消费者）** | `tools/dsh/probes/settings-redact-types.ts`、`tests/test_dsh_023_settings_redact.py`、`T-06` `$env:TEMP` 外部消费者 | TS `tsc` 1 正 + 3 负、Auto 跨包 1 正 + 3 负通过；V-03 4 项变异负控（union 只认首分支、真假值替代 undefined、丢弃未知键、就地删键）全触发拒绝；`T-06` `$env:TEMP` 独立消费者实测通过缺省字段、`["a.b"]`/`["a","b"]` 防撞去重、多分支折叠、冻结对象保护与第 67 行往返（`engine=="a2r"`, `legacy_dispatches==0`） |

## 提交记录（`plan-023-dev`）

| 提交 | 内容 |
|---|---|
| `7e55c75` | `dsh(023): settings redactSecrets, volatile-config line 67 closure & R2-B full V-05 pass`（18 files, +1556/-36；T-06 复审绑定基线） |
| 后续文档提交 | `T-06` 独立复审报告（[`023-dsh-settings-redact.md`](../reviews/023-dsh-settings-redact.md)）、本交付报告、`docs/designs/014-native-harness.md` 与 `docs/roadmaps/native-harness.md` 回标及归档 [`docs/plans/archived/023-dsh-settings-redact.md`](../plans/archived/023-dsh-settings-redact.md) |

## 实测命令（V-05 全量）

1. `python -B tools/dsh/verify.py check-source` & `compare`（`001..010`, `018..023` 共 16 项）-> **全部 32 次运行退出码 `0` PASS**（`001` `7/7`, `002` `2/2`, `004` `1/1`, `009` `2/2`, `022` `17/17`, `023` `9/9`）。
2. `python -B -m unittest discover -s tests -p "test_dsh_*.py" -v`（覆盖 `001..023` 全部 23 份单测）-> **`Ran 124 tests in 10474.407s — OK`**。
3. `T-06` 独立复审（[`023-dsh-settings-redact.md`](../reviews/023-dsh-settings-redact.md)）-> **`outcome: pass`**，**`blocking_findings: 0`**；重放 `check-source 023`/`010`/`022`、`compare 023`、`test_dsh_023_settings_redact.py`（`4/4 OK`）及 `$env:TEMP` 外部消费者探针。
4. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-023/auto-musk` -> `wt-guard: clean`。

## R3 Cordis 依赖与入口盘点（V-04 交接下一批次）

基于冻结 RC `9c2670d3` 实查 [`vendor/cordis/src/`](https://github.com/deepseek-ai/deepseek-harness/tree/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cordis/src) 与 `scripts/cordis-core-lifecycle.spec.ts`：

| 层次 / 文件 | 运行时导入（需先行或同环可用） | 类型仅导入（Type-Only） | 导出核心符号 / 测试入口 |
|---|---|---|---|
| **底座工具** `vendor/cordis/src/utils.ts` | `@deepseek-ai/cosmokit` (`defineProperty`) | `./index.ts` (`Context`, `Service`) | `DisposableList`, `Tracker`, `symbols`, `isConstructor`, `joinPrototype`, `isObject`, `getPropertyDescriptor`, `getTraceable`, `withProps`, `createCallable`, `composeError`, `buildOuterStack` |
| **6 文件运行时环** `context.ts` | `./events.ts` (`EventsService`), `./logger.ts` (`LoggerService`), `./reflect.ts` (`ReflectService`), `./registry.ts` (`RegistryService`), `./utils.ts` (`getTraceable`, `symbols`), `./fiber.ts` (`Fiber`) | `@deepseek-ai/cosmokit` (`Dict`), `./registry.ts` (`InjectKey`) | `Context`（接口声明合并 + 运行时类） |
| **6 文件运行时环** `events.ts` | `@deepseek-ai/cosmokit` (`defineProperty`), `./context.ts`, `./fiber.ts` (`Fiber`, `FiberState`, `resolveConfig`), `./utils.ts` (`DisposableList`, `symbols`) | `@deepseek-ai/cosmokit` (`Awaitable`, `Promisify`) | `isBailed`, `EventsService`, `Events`, `Hook`, `DispatchMode`, `EventOptions` |
| **6 文件运行时环** `fiber.ts` | `@deepseek-ai/cosmokit` (`defineProperty`, `isNullable`), `./context.ts`, `./utils.ts` (`buildOuterStack`, `composeError`, `DisposableList`, `getTraceable`, `isConstructor`, `isObject`, `symbols`) | `@deepseek-ai/cosmokit` (`Awaitable`, `Dict`), `./registry.ts` (`Plugin`), `./reflect.ts` (`Impl`), `@standard-schema/spec` (`StandardSchemaV1`) | `ValidationError`, `resolveConfig`, `Disposable`, `Effect`, `EffectMeta`, `FiberState`, `CordisError`, `Fiber` |
| **6 文件运行时环** `logger.ts` | `@deepseek-ai/cosmokit` (`defineProperty`, `hyphenate`), `./context.ts`, `./fiber.ts`, `./utils.ts` (`createCallable`, `joinPrototype`, `symbols`) | `./utils.ts` (`Tracker`) | `LoggerLevel`, `Logger`, `LoggerService`, `defaultFormatters`, `c16`/`c256` |
| **6 文件运行时环** `reflect.ts` | `@deepseek-ai/cosmokit` (`defineProperty`, `isNullable`), `./context.ts`, `./utils.ts` (`getTraceable`, `symbols`, `withProps`), `./fiber.ts` (`Fiber`, `FiberState`) | `@deepseek-ai/cosmokit` (`Dict`) | `Property`, `Impl`, `ReflectService` |
| **6 文件运行时环** `registry.ts` | `@deepseek-ai/cosmokit` (`defineProperty`), `./context.ts`, `./fiber.ts`, `./utils.ts` (`buildOuterStack`, `DisposableList`, `symbols`, `withProps`) | `@deepseek-ai/cosmokit` (`Dict`), `@standard-schema/spec` (`StandardSchemaV1`) | `Inject`, `InjectKey`, `Plugin`, `RegistryService` |
| **服务基类** `vendor/cordis/src/service.ts` | `@deepseek-ai/cosmokit` (`defineProperty`), `./context.ts`, `./utils.ts` (`createCallable`, `joinPrototype`, `symbols`) | `./utils.ts` (`Tracker`) | `Service` |
| **包桶入口** `vendor/cordis/src/index.ts` | `./context.ts`, `./events.ts`, `./fiber.ts`, `./logger.ts`, `./registry.ts`, `./service.ts`, `./utils.ts` | `@deepseek-ai/cosmokit` (`Volatile`, `VolatileSnapshot`) | 全量重导出以上 7 个文件 + `Volatile`/`VolatileSnapshot` 类型 |
| **首批原测入口** `scripts/cordis-core-lifecycle.spec.ts` | `@deepseek-ai/cordis` (`Context`, `FiberState`), `vitest` | `@deepseek-ai/cosmokit` (`Awaitable`) | `'Cordis rc.11 lifecycle'`（`awaits the latest update while loading (inject: false/true)` 等异步重配置生命周期原测） |
