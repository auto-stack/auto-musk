# Auto Musk · DSH 源码级原生移植路线

> 2026-12-18 · [设计 014](../designs/014-native-harness.md) · 冻结 `dsh-v0.2.2-rc.5`（`9c2670d3`）。R1～R2 全部 27 项、R3-A 装配底座全部 5 项（`PLAN-028`～`032`，共 17 个 `vendor/` 源文件）与 R3-B 全部 10 片（`PLAN-033` `cmdline`、`PLAN-034` 四件套纯逻辑工具包、`PLAN-035` `home-paths`/`atomic-write`、`PLAN-036` `packages/util/values`、`PLAN-037` `packages/util/native-command`、`PLAN-038`～`041` `@deepseek-ai/dsh-app-boot` 22/22、`PLAN-042` `config-editor` 1/1 + `settings` 4/4）均已交付并验收通过，正式收官 R3 并交接 R4。

## R1 · 从四个叶子文件开始

RC 的以下四个 TS 实现文件均没有运行时 import。`dsh-deque` 和 `dsh-error` 清单中的 Cordis 为 peer/dev 声明。`vendor/cordis/src/context.ts` 已依赖多个运行服务，`packages/util/chunked-list/src/index.ts` 还依赖 zod，均留待前置能力明确后安排。

| 执行顺序 | 源文件与计划 | 前置 | 交付判据 | 状态 |
|---|---|---|---|---|
| 1 | [PLAN-001 · Deque](../plans/archived/001-dsh-deque.md) · `packages/util/deque/src/index.ts` | 固定 RC | 建最小基线、对照入口与首个 Auto 模块。7 项原测逐项对应，检查清槽、回绕与扩缩容 | 已完成（[报告](../reports/001-dsh-deque.md) · [复审](../reviews/001-dsh-deque.md)） |
| 2 | [PLAN-002 · HarnessError](../plans/archived/002-dsh-harness-error.md) · `packages/util/error/src/index.ts` | [PLAN-001](../plans/archived/001-dsh-deque.md) | 2 项原测、派生类型、错误码与 cause 身份保持 | 已完成（[报告](../reports/002-dsh-harness-error.md) · [复审](../reviews/002-dsh-harness-error.md)） |
| 3 | [PLAN-003 · CosmoKit misc](../plans/archived/003-dsh-cosmokit-misc.md) · `vendor/cosmokit/src/misc.ts` | 001 对照入口 | 类型工具与运行时函数、枚举次序、回调、属性描述符逐符号对照 | 已完成（[交付报告](../reports/003-dsh-cosmokit-misc.md) · [复审](../reviews/003-dsh-cosmokit-misc.md) · [映射](../../upstream/maps/vendor/cosmokit/src/misc.toml)） |
| 4 | [PLAN-004 · CosmoKit volatile](../plans/archived/004-dsh-cosmokit-volatile.md) · `vendor/cosmokit/src/volatile.ts` | 001 对照入口、003 的值表示 | 冻结快照、稳定引用、路径枚举和更新通过双端实测 | 已完成（[交付报告](../reports/004-dsh-cosmokit-volatile.md) · [复审](../reviews/004-dsh-cosmokit-volatile.md) · [映射](../../upstream/maps/vendor/cosmokit/src/volatile.toml)） |

默认按表串行，前置指已复审并落地。002 和 003 共享测试入口，排期顺序与 TS 导入依赖分开记录。001 的建表和工具只服务首个真实移植。每个计划发现语言缺口时按[设计 §4](../designs/014-native-harness.md#4-auto-能力缺口与-rust-边界)交接，保留阻塞用例和精确的恢复条件。

R1 的四个文件已完成 Win64 原生对照。已交付范围见[设计 §2.1](../designs/014-native-harness.md#21-文件符号和修改的对应)。004 从 `scripts/volatile-config.spec.ts` 单独签收了第 121 行用例，余下 16 项按[来源映射](../../upstream/maps/vendor/cosmokit/src/volatile.toml)继续跟踪。

<a id="r2-a"></a>

## R2-A · 补齐 CosmoKit 包

本轮覆盖固定 RC 中 `vendor/cosmokit/src/` 剩余五个文件。用 005 接通含依赖的验证，006、007 负责字符串和时间，008、009 共用一个 types.at 和同源映射，010 在独立消费包里从 index 验收。

| 计划 | 来源 | 前置 | 交付判据 | 状态 |
|---|---|---|---|---|
| [PLAN-005](../plans/archived/005-dsh-cosmokit-array.md) · 数组集合、稀疏槽与原地删除 | `array.ts` | 003、004 已落地 | 七个导出逐项对照，区分空槽、undefined 与 NaN | 已完成（[交付报告](../reports/005-dsh-cosmokit-array.md) · [复审](../reviews/005-dsh-cosmokit-array.md) · [映射](../../upstream/maps/vendor/cosmokit/src/array.toml)） |
| [PLAN-006](../plans/archived/006-dsh-cosmokit-string.md) · 字符串状态机、键名与类型别名 | `string.ts` | 005 的验证驱动 | 按 UTF-16 语义核验状态机、别名、属性和路径 | 已完成（[交付报告](../reports/006-dsh-cosmokit-string.md) · [复审](../reviews/006-dsh-cosmokit-string.md) · [映射](../../upstream/maps/vendor/cosmokit/src/string.toml)） |
| [PLAN-007](../plans/archived/007-dsh-cosmokit-time.md) · Time 时间解析、偏移与格式化 | `time.ts` | 006 的 TS 变换入口 | 固定时钟验证日期边界、偏移状态和日志格式 | 已完成（[交付报告](../reports/007-dsh-cosmokit-time.md) · [复审](../reviews/007-dsh-cosmokit-time.md) · [映射](../../upstream/maps/vendor/cosmokit/src/time.toml)） |
| [PLAN-008](../plans/archived/008-dsh-cosmokit-binary.md) · types.ts 的类型判定与 Binary | `types.ts` | 005 的值表示、006 的 TS 变换入口，排在 007 后 | 验证重载、视图切片、编码与无 Buffer 分支 | 已完成（[交付报告](../reports/008-dsh-cosmokit-binary.md) · [复审](../reviews/008-dsh-cosmokit-binary.md) · [映射](../../upstream/maps/vendor/cosmokit/src/types.toml)） |
| [PLAN-009](../plans/archived/009-dsh-cosmokit-clone-equality.md) · types.ts 的 clone、deepEqual 与 Volatile 联验 | `types.ts` | 003、004、005、007、008 | 对象图和严格比较对齐，接回 004 的稀疏数组原测 | 已完成（[交付报告](../reports/009-dsh-cosmokit-clone-equality.md) · [复审](../reviews/009-dsh-cosmokit-clone-equality.md) · [映射](../../upstream/maps/vendor/cosmokit/src/types.toml)） |
| [PLAN-010](../plans/archived/010-dsh-cosmokit-index.md) · CosmoKit 包入口、跨模块消费与资源验证 | `index.ts` | 003～009 全部交付 | 六路重导出、40 个运行时名称及类型面通过独立消费 | 已完成（[交付报告](../reports/010-dsh-cosmokit-index.md) · [复审](../reviews/010-dsh-cosmokit-index.md) · [映射](../../upstream/maps/vendor/cosmokit/src/index.toml)） |

### 执行与签收

- 默认按 005 → 010 顺序交付。共享 `tools/dsh/verify.py`、`upstream/dsh.lock`、`misc.at` 与映射的修改串行进行。排期依赖与源码 import 分开看。array 引用 misc，string 和 time 没有运行时导入，types 依赖 misc 和 volatile，index 重导出全部六个实现模块。
- 先读 [Auto 缺口处理约定](../designs/014-native-harness.md#4-auto-能力缺口与-rust-边界)。005 关注稀疏槽与相等性，006 关注 UTF-16 和类型别名，007 关注时钟与日历，008～009 关注二进制视图、对象图和身份。用实测最小源决定是否需要改 Auto 或标准库。
- 009 接回第 133 行稀疏数组原测，第 99 行单列比较器对照和待验的 Schemastery 构造。010 汇总全部 17 项的归属，跨包场景留给真实消费者联验。同一 TS 文件只计一次，报告同时列出原测、补充探针和未覆盖分支。
- R2-A 的完成条件为七个源文件对齐、包入口 40 个运行时导出及类型映射可验证、外部消费者通过、001～010 回归通过，并在同一进程中验证容器引用的释放。010 提交下一批真实依赖边和仍待验证的上层入口。

<a id="r2-next"></a>

## R2-A 补差 · 先修验证，再补源码等价

2026-12-14 复核确认原 005～010 均已交付。新抽样发现 7 项双端差异，另有查找成本、类型和回收证据缺口。历史通过记录的覆盖范围见[复核报告](../reviews/r2-a-port-audit.md)。以下新计划只跟踪新增工作。

| 计划 | 范围 | 签收条件 | 草案状态 |
|---|---|---|---|
| [PLAN-011](../plans/archived/011-dsh-verify-contract.md) | 差分验证器与来源检查 | 拦截假通过，允许下一包注册 | 已完成（[交付报告](../reports/011-dsh-verify-contract.md) · [复审](../reviews/011-dsh-verify-contract.md)） |
| [PLAN-012](../plans/archived/012-dsh-set-sparse.md) | 集合复杂度与稀疏快照 | 保序集合与快照空槽都对齐 | 已完成（[交付报告](../reports/012-dsh-set-sparse.md) · [复审](../reviews/012-dsh-set-sparse.md)） |
| [PLAN-013](../plans/archived/013-dsh-string-identity.md) | 字符串别名、类型与数字属性键 | 区分别名身份、值等价和类型约束 | 已完成（[交付报告](../reports/013-dsh-string-identity.md) · [复审](../reviews/013-dsh-string-identity.md)） |
| [PLAN-014](../plans/archived/014-dsh-time-precision.md) | 时间精度、无效日期和区域环境 | 保留小数与无效日期，去掉环境常量 | 已完成（[交付报告](../reports/014-dsh-time-precision.md) · [复审](../reviews/014-dsh-time-precision.md)） |
| [PLAN-015](../plans/archived/015-dsh-binary-edge.md) | Binary 两种解码环境与边界输入 | 恢复 URL 安全字母与回退 parseInt 语义 | 已完成（[交付报告](../reports/015-dsh-binary-edge.md) · [复审](../reviews/015-dsh-binary-edge.md)） |
| [PLAN-016](../plans/archived/016-dsh-graph-fidelity.md) | clone 身份缓存、访问器与 URL 比较 | 恢复对象图成本、访问器调用和 URL 规范化 | 已完成（[交付报告](../reports/016-dsh-graph-fidelity.md) · [复审](../reviews/016-dsh-graph-fidelity.md)） |
| [PLAN-017](../plans/archived/017-dsh-package-lifetime.md) | 包导出、活根所有权与长进程验收 | 实测 40 个绑定、类型导出与真实回收 | 已完成（[交付报告](../reports/017-dsh-package-lifetime.md) · [复审](../reviews/017-dsh-package-lifetime.md)） |

011～017 沿用受影响计划的验证入口，使用各自的新增单测承载反例。原始实现和差分结果分别记录。对历史已通过的样例保留回归，任何一端未测、工具跳过或以常量代替观测的行为都留作待验。017 签收前重放本轮七项差异和所有跨模块检查。

## R2-B · Schemastery 与首个跨包配置消费者

从 010 的交接表继续。Schemastery 3.19.0 的运行时依赖是 CosmoKit，@standard-schema/spec 为类型依赖。018～022 共同拥有同一份 962 行 TS 源文件的映射，沿用一致的 Schema 值、引用图和错误模型。023 补 settings 的真实脱敏消费。

| 计划 | 范围 | 签收条件 | 草案状态 |
|---|---|---|---|
| [PLAN-018](../plans/archived/018-dsh-schema-core.md) | Schemastery 构造、解析与标准验证接口 | 从公开 Schema 入口完成调用与错误分流 | 已完成（[交付报告](../reports/018-dsh-schema-core.md) · [复审](../reviews/018-dsh-schema-core.md) · [映射](../../upstream/maps/vendor/schemastery/src/index.toml)） |
| [PLAN-019](../plans/archived/019-dsh-schema-primitives.md) | 基础校验器、数值约束与 bitset | 数值步进、输入类型和二元结果逐项一致 | 已完成（[交付报告](../reports/019-dsh-schema-primitives.md) · [复审](../reviews/019-dsh-schema-primitives.md) · [映射](../../upstream/maps/vendor/schemastery/src/index.toml)） |
| [PLAN-020](../plans/archived/020-dsh-schema-compose.md) | 容器、组合、写回与类型转换 | 区分返回结果、输入变更与回调次数 | 已完成（[交付报告](../reports/020-dsh-schema-compose.md) · [复审](../reviews/020-dsh-schema-compose.md) · [映射](../../upstream/maps/vendor/schemastery/src/index.toml)） |
| [PLAN-021](../plans/archived/021-dsh-schema-roundtrip.md) | 元数据、引用图重建与延迟解析 | 同一配置图可跨端往返与简化 | 已完成（[交付报告](../reports/021-dsh-schema-roundtrip.md) · [复审](../reviews/021-dsh-schema-roundtrip.md) · [映射](../../upstream/maps/vendor/schemastery/src/index.toml)） |
| [PLAN-022](../plans/archived/022-dsh-schema-volatile.md) | Volatile 位置检查与真实 Config 联验 | 覆盖 volatile-config 的 16 项并核对第 99 行 | 已完成（[交付报告](../reports/022-dsh-schema-volatile.md) · [复审](../reviews/022-dsh-schema-volatile.md) · [映射](../../upstream/maps/vendor/schemastery/src/index.toml)） |
| [PLAN-023](../plans/archived/023-dsh-settings-redact.md) | 配置脱敏与 Schemastery 跨包签收 | 9 个脱敏原测、完整 17 项配置原测与下批依赖 | 已完成（[交付报告](../reports/023-dsh-settings-redact.md) · [复审](../reviews/023-dsh-settings-redact.md) · [映射](../../upstream/maps/packages/settings/settings/src/redact.toml)） |

### 顺序与交接

- 按 011 → 023 逐份落地，前一份复审通过、快进合入后才进入下一份实施。每次复查实际接口与原假设，共用验证驱动、锁文件、符号表和 index.at 串行修改。编号用于排期，实际 import 与类型依赖另记。
- DeepSeek Flash 在核心负责人冻结接口、样例和失败条件后承接 T-02、T-04。T-01、T-03 和 T-05 由核心负责人执行，独立复审和落地验收另行负责。遇到新类型、语义分支、性能或资源所有权问题回到 T-01，按[设计 §4](../designs/014-native-harness.md#4-auto-能力缺口与-rust-边界)处理。
- 022 要求 16 项配置案例有 Auto 侧对照，023 接入第 67 行，独立核对 17 个配置案例和 9 个 settings 案例。不得重复累加 004、009 的历史案数。
- 后续 Cordis 先验证 utils.ts 的运行依赖，再处理 context、events、fiber、reflect、registry、logger 的运行时依赖环。service.ts、index.ts 按实际引用接入。首批候选原测为 scripts/cordis-core-lifecycle.spec.ts。按 023 的实测交接表分配编号。

## R2-C · Cordis 核心运行时与服务模型

按 023 的实测交接表与依赖环分析推进 `vendor/cordis/src/` 9 个文件（仅依赖 `@deepseek-ai/cosmokit` 与类型仅导入 `@standard-schema/spec`）。`024` 先落地无同包运行循环的工具底座；`025`～`026` 将 `context`/`reflect`/`events`/`logger`/`fiber`/`registry` 6 文件强连通分量拆为接口基座与异步生命周期机两步闭合并对接 `scripts/cordis-core-lifecycle.spec.ts`；`027` 收口 `service.ts`、`index.ts` 与 R3 `loader`/`include` 依赖交接。

| 计划 | 范围 | 签收条件 | 草案状态 |
|---|---|---|---|
| [PLAN-024](../plans/archived/024-dsh-cordis-utils.md) · Cordis 工具底座、可释放列表、代理追踪与错误栈合成 | `vendor/cordis/src/utils.ts`（前置 `010`） | `DisposableList`、18 项 `symbols`、`isConstructor`/`joinPrototype`、`withProps`/`getTraceable`/`createCallable` 与 `composeError`/`buildOuterStack` 双端等价 | 已完成（[交付报告](../reports/024-dsh-cordis-utils.md) · [复审](../reviews/024-dsh-cordis-utils.md) · [映射](../../upstream/maps/vendor/cordis/src/utils.toml)） |
| [PLAN-025](../plans/archived/025-dsh-cordis-core.md) · Cordis 运行时核（上）：Context、Reflect、Events 与 Logger | `context.ts` / `reflect.ts` / `events.ts` / `logger.ts`（前置 `024`） | 上下文代理、`provide`/`accessor`/`mixin`、`emit`/`parallel`/`serial`/`bail`/`waterfall`、符号事件、`next()` 重入拒绝与结构化日志输出 | 已完成（[交付报告](../reports/025-dsh-cordis-core.md) · [复审](../reviews/025-dsh-cordis-core.md) · [context](../../upstream/maps/vendor/cordis/src/context.toml) / [reflect](../../upstream/maps/vendor/cordis/src/reflect.toml) / [events](../../upstream/maps/vendor/cordis/src/events.toml) / [logger](../../upstream/maps/vendor/cordis/src/logger.toml)） |
| [PLAN-026](../plans/archived/026-dsh-cordis-lifecycle.md) · Cordis 运行时核（下）：Fiber 异步生命周期机与 Registry | `fiber.ts` / `registry.ts`（前置 `025`） | `PENDING`/`LOADING`/`ACTIVE`/`FAILED`/`UNLOADING`/`DISPOSED` 确定性调度、合并更新与清退序，闭合 6 文件 SCC 与 12 项 `cordis-core-lifecycle.spec.ts` | 已完成（[交付报告](../reports/026-dsh-cordis-lifecycle.md) · [复审](../reviews/026-dsh-cordis-lifecycle.md) · [fiber](../../upstream/maps/vendor/cordis/src/fiber.toml) / [registry](../../upstream/maps/vendor/cordis/src/registry.toml)） |
| [PLAN-027](../plans/archived/027-dsh-cordis-service-index.md) · Cordis Service 基类、包桶入口与 R2-C 跨包签收 | `vendor/cordis/src/service.ts` / `index.ts`（前置 `026`） | `Service` 调用与继承链、`[Symbol.hasInstance]`、完整桶重导出与跨包消费、交接 R3（`loader`/`include`） | 已完成（[交付报告](../reports/027-dsh-cordis-service-index.md) · [复审](../reviews/027-dsh-cordis-service-index.md) · [service](../../upstream/maps/vendor/cordis/src/service.toml) / [index](../../upstream/maps/vendor/cordis/src/index.toml)） |

## R3-A · 装配底座（Loader / Group / Timer / Logger-Console / Include）

按 027 交接清单先补齐 `@deepseek-ai/cordis-plugin-loader`、`@deepseek-ai/cordis-plugin-group`、`@deepseek-ai/cordis-plugin-timer`、`@deepseek-ai/cordis-plugin-logger-console` 与 `@deepseek-ai/cordis-plugin-include` 共 17 个源文件。`028` 先落地无同包运行环的配置表达式与 volatile 差异比较，并对接 `scripts/loader-config-diff.spec.ts` 11 项原测；`029`～`030` 拆解 `loader/src/config/{entry,group,isolate,tree}.ts` 4 文件运行环并补齐 `resolve`/`internal`/`index` 与 `group`（对接 `scripts/cordis-loader-resolve.spec.ts`）；`031`～`032` 交付 `timer`/`logger-console` 与 `include`（`journal`/`patch`/`index`），为 R3-B（`app-boot`/`cmdline`/`settings`）提供完整 `vendor/` 装配底座。

| 计划 | 范围 | 签收条件 | 草案状态 |
|---|---|---|---|
| [PLAN-028](../plans/archived/028-dsh-loader-config-diff.md) · Loader 配置表达式求值、插值与 Volatile 原始比较 | `vendor/loader/src/config/{utils,diff}.ts`（前置 `010`, `022`, `027`） | `isJsExpr`/`evaluate`/`interpolate`、`equalExceptVolatile`（Schemastery 元数据判别、defaults/DAG/递归、原样比较）与 11 项 `loader-config-diff.spec.ts` | 已完成（[交付报告](../reports/028-dsh-loader-config-diff.md) · [复审](../reviews/028-dsh-loader-config-diff.md) · [utils](../../upstream/maps/vendor/loader/src/config/utils.toml) / [diff](../../upstream/maps/vendor/loader/src/config/diff.toml)） |
| [PLAN-029](../plans/archived/029-dsh-loader-config-tree.md) · Loader 配置组、隔离作用域、节点 Entry 与装配树 | `vendor/loader/src/config/{entry,group,isolate,tree}.ts`（前置 `028`） | 4 文件同包运行环拆核、配置组挂载、隔离注入与热更新分流 | 已完成（[交付报告](../reports/029-dsh-loader-config-tree.md) · [复审](../reviews/029-dsh-loader-config-tree.md) · [entry](../../upstream/maps/vendor/loader/src/config/entry.toml) / [group](../../upstream/maps/vendor/loader/src/config/group.toml) / [isolate](../../upstream/maps/vendor/loader/src/config/isolate.toml) / [tree](../../upstream/maps/vendor/loader/src/config/tree.toml)） |
| [PLAN-030](../plans/archived/030-dsh-loader-index-group.md) · Loader 解析器、内置适配、入口桶与 Group 包 | `vendor/loader/src/{resolve,internal,index}.ts` + `vendor/group/src/index.ts`（前置 `029`） | 完成 `loader` 9/9 与 `group` 1/1，对接 `scripts/cordis-loader-resolve.spec.ts` | 已完成（[交付报告](../reports/030-dsh-loader-index-group.md) · [复审](../reviews/030-dsh-loader-index-group.md) · [resolve](../../upstream/maps/vendor/loader/src/resolve.toml) / [internal](../../upstream/maps/vendor/loader/src/internal.toml) / [index](../../upstream/maps/vendor/loader/src/index.toml) / [group](../../upstream/maps/vendor/group/src/index.toml)） |
| [PLAN-031](../plans/archived/031-dsh-timer-logger-console.md) · Cordis Timer 定时服务与 Console 日志适配器 | `vendor/timer/src/index.ts` + `vendor/logger-console/src/{shared,index,browser}.ts`（前置 `027`） | `setTimeout`/`setInterval`/`throttle`/`debounce` 生命周期绑定与双端控制台日志格式化 | 已完成（[交付报告](../reports/031-dsh-timer-logger-console.md) · [复审](../reviews/031-dsh-timer-logger-console.md) · [timer](../../upstream/maps/vendor/timer/src/index.toml) / [shared](../../upstream/maps/vendor/logger-console/src/shared.toml) / [index](../../upstream/maps/vendor/logger-console/src/index.toml) / [browser](../../upstream/maps/vendor/logger-console/src/browser.toml)） |
| [PLAN-032](../plans/archived/032-dsh-include.md) · Cordis Include 增量挂载、日志台账与热补丁 | `vendor/include/src/{journal,patch,index}.ts`（前置 `030`） | 闭环全部 `vendor/` 装配配套，交接 R3-B（`app-boot` / `cmdline` / `settings`） | 已完成（[交付报告](../reports/032-dsh-include.md) · [复审](../reviews/032-dsh-include.md) · [journal](../../upstream/maps/vendor/include/src/journal.toml) / [patch](../../upstream/maps/vendor/include/src/patch.toml) / [index](../../upstream/maps/vendor/include/src/index.toml)） |

## R3-B · 启动装配、命令行与设置（Cmdline / App-Boot / Config-Editor / Settings）

从 R3-A（`030`/`032`）与 `023` 继续，补齐启动命令行交接、工具叶子依赖、`app-boot`（Profile 解析、Schema 投影、兼容性校验）、`config-editor` 与 `packages/settings/settings` 剩余表单/读写模块。

| 计划 | 范围 | 签收条件 | 草案状态 |
|---|---|---|---|
| [PLAN-033](../plans/archived/033-dsh-cmdline.md) · DSH Cmdline 命令行参数交接与 Stdio 退出生命周期 | `packages/boot/cmdline/src/index.ts`（前置 `010`, `027`, `030`, `032`） | `provideCmdline` 冻结快照、`parseCmdline` 递归子命令动作与结构化 `CommanderError` 退出、真实 `Loader`+`Include` `!!js` 解析、`exitOnStdinEnd` EOF/微任务/`AppReady`、20 项 `cmdline.spec.ts` 全同 | 已完成（[交付报告](../reports/033-dsh-cmdline.md) · [复审](../reviews/033-dsh-cmdline.md) · [映射](../../upstream/maps/packages/boot/cmdline/src/index.toml)） |
| [PLAN-034](../plans/archived/034-dsh-boot-util-core.md) · 启动前置纯逻辑工具包 | `package-manifest` / `official-bundles` / `brand` / `launch-environment`（前置 `010`, `027`, `033`） | 4 包 8 文件纯 Auto 对齐、18 项 Vitest 与双端轨迹全同 | 已完成（[交付报告](../reports/034-dsh-boot-util-core.md) · [复审](../reviews/034-dsh-boot-util-core.md) · [manifest](../../upstream/maps/packages/util/package-manifest/src/index.toml) / [bundles](../../upstream/maps/packages/util/official-bundles/src/index.toml) / [brand](../../upstream/maps/packages/util/brand/src/index.toml) / [launch-env](../../upstream/maps/packages/util/launch-environment/src/index.toml)） |
| [PLAN-035](../plans/archived/035-dsh-boot-util-fs.md) · 启动前置宿主文件系统工具包 | `home-paths` / `atomic-write`（前置 `010`, `027`, `034`） | 2 包 2 文件纯 Auto 对齐、`home-paths` 17 项 + `atomic-write` 36 项 Vitest 与双端轨迹全同 | 已完成（[交付报告](../reports/035-dsh-boot-util-fs.md) · [复审](../reviews/035-dsh-boot-util-fs.md) · [home-paths](../../upstream/maps/packages/util/home-paths/src/index.toml) / [atomic-write](../../upstream/maps/packages/util/atomic-write/src/index.toml)） |
| [PLAN-036](../plans/archived/036-dsh-util-values.md) · 启动前置值与流式解析工具包 | `packages/util/values`（前置 `010`, `022`, `027`） | 2 文件拆环纯 Auto 对齐、102 项 Vitest 与双端轨迹全同 | 已完成（[交付报告](../reports/036-dsh-util-values.md) · [复审](../reviews/036-dsh-util-values.md) · [index](../../upstream/maps/packages/util/values/src/index.toml) / [partial-json](../../upstream/maps/packages/util/values/src/partial-json.toml)） |
| [PLAN-037](../plans/archived/037-dsh-native-command.md) · 启动前置本机命令与文件打开器 | `packages/util/native-command`（前置 `010`, `022`, `027`） | 9 文件纯 Auto 对齐、Win32 `95/96` Vitest（`1` skipped）与双端轨迹全同 | 已完成（[交付报告](../reports/037-dsh-native-command.md) · [复审](../reviews/037-dsh-native-command.md) · [index](../../upstream/maps/packages/util/native-command/src/index.toml) / [path-opener](../../upstream/maps/packages/util/native-command/src/path-opener.toml) / [file-apps](../../upstream/maps/packages/util/native-command/src/file-applications.toml)） |
| [PLAN-038](../plans/archived/038-dsh-app-boot-foundation.md) · App-Boot 底座叶子（平台准入、插件/Profile 兼容与启动诊断） | `packages/boot/app-boot/src/{bundle-platform,plugin-compatibility,profile-compatibility,startup-diagnostics}.ts`（前置 `030`, `035`, `037`） | 4 无环文件纯 Auto 对齐（内建 SemVer 2.0、自有属性检查、`0o600` 原子豁免与 256 行启动诊断）、140 项 Vitest 与双端轨迹全同 | 已完成（[交付报告](../reports/038-dsh-app-boot-foundation.md) · [复审](../reviews/038-dsh-app-boot-foundation.md) · [bundle-platform](../../upstream/maps/packages/boot/app-boot/src/bundle-platform.toml) / [plugin-compat](../../upstream/maps/packages/boot/app-boot/src/plugin-compatibility.toml) / [profile-compat](../../upstream/maps/packages/boot/app-boot/src/profile-compatibility.toml) / [startup-diag](../../upstream/maps/packages/boot/app-boot/src/startup-diagnostics.toml)） |
| [PLAN-039](../plans/archived/039-dsh-app-boot-config-schema.md) · App-Boot Config-Schema 投影引擎 | `packages/boot/app-boot/src/config-schema/{types,native,pattern,projector,document}.ts`（前置 `022`, `038`） | `isNativeConfigSchema`、`createPatternCheck` 正则可移植性、Schemastery JSON Schema 2020-12 投影与 `buildConfigSchemaDocument`（`117/117` 项 Vitest 与双端轨迹全同） | 已完成（[交付报告](../reports/039-dsh-app-boot-config-schema.md) · [复审](../reviews/039-dsh-app-boot-config-schema.md) · [types](../../upstream/maps/packages/boot/app-boot/src/config-schema/types.toml) / [native](../../upstream/maps/packages/boot/app-boot/src/config-schema/native.toml) / [pattern](../../upstream/maps/packages/boot/app-boot/src/config-schema/pattern.toml) / [projector](../../upstream/maps/packages/boot/app-boot/src/config-schema/projector.toml) / [document](../../upstream/maps/packages/boot/app-boot/src/config-schema/document.toml)） |
| [PLAN-040](../plans/archived/040-dsh-app-boot-resolution.md) · App-Boot Profile 解析、包元信息与兼容预检 | `packages/boot/app-boot/src/{profile-resolution/{legacy-links,resolver,worker-bootstrap},package-meta,compatibility-preflight}.ts`（前置 `034`, `035`, `038`） | Profile 符号链接与运行时路由拦截、Worker 引导、包元信息读取与兼容预检（Win32 `363/368` Vitest + `5` 受控跳过全覆补验与双端轨迹全同） | 已完成（[交付报告](../reports/040-dsh-app-boot-resolution.md) · [复审](../reviews/040-dsh-app-boot-resolution.md) · [legacy-links](../../upstream/maps/packages/boot/app-boot/src/profile-resolution/legacy-links.toml) / [resolver](../../upstream/maps/packages/boot/app-boot/src/profile-resolution/resolver.toml) / [worker-bootstrap](../../upstream/maps/packages/boot/app-boot/src/profile-resolution/worker-bootstrap.toml) / [package-meta](../../upstream/maps/packages/boot/app-boot/src/package-meta.toml) / [compatibility-preflight](../../upstream/maps/packages/boot/app-boot/src/compatibility-preflight.toml)） |
| [PLAN-041](../plans/archived/041-dsh-app-boot-index.md) · App-Boot Profile 与启动装配入口 | `packages/boot/app-boot/src/{profile-resolution/service,profile,profile-plugins,profile-sanitize,profile-context,config-schema/{collect,index},index}.ts`（前置 `039`, `040`） | Profile 服务注入与创建/切换/清理/隔离上下文、Schema 收集与完整 `app-boot` 22/22 桶收口（`250/250` Vitest 与双端轨迹全同） | 已完成（[交付报告](../reports/041-dsh-app-boot-index.md) · [复审](../reviews/041-dsh-app-boot-index.md) · [index](../../upstream/maps/packages/boot/app-boot/src/index.toml) / [profile](../../upstream/maps/packages/boot/app-boot/src/profile.toml) / [plugins](../../upstream/maps/packages/boot/app-boot/src/profile-plugins.toml) / [sanitize](../../upstream/maps/packages/boot/app-boot/src/profile-sanitize.toml) / [context](../../upstream/maps/packages/boot/app-boot/src/profile-context.toml) / [service](../../upstream/maps/packages/boot/app-boot/src/profile-resolution/service.toml) / [collect](../../upstream/maps/packages/boot/app-boot/src/config-schema/collect.toml) / [config-index](../../upstream/maps/packages/boot/app-boot/src/config-schema/index.toml)） |
| [PLAN-042](../plans/archived/042-dsh-config-editor-settings.md) · Config-Editor 与 Settings 收口 | `packages/boot/config-editor/src/index.ts` + `packages/settings/settings/src/{types,schema,index}.ts`（前置 `023`, `032`, `041`） | 闭合 `settings` 4/4 与 `config-editor` 读写热更新（`37/37` Vitest + `023` `9/9` 与双端轨迹全同），完成 R3-B / R3 | 已完成（[交付报告](../reports/042-dsh-config-editor-settings.md) · [复审](../reviews/042-dsh-config-editor-settings.md) · [config-editor](../../upstream/maps/packages/boot/config-editor/src/index.toml) / [types](../../upstream/maps/packages/settings/settings/src/types.toml) / [schema](../../upstream/maps/packages/settings/settings/src/schema.toml) / [settings](../../upstream/maps/packages/settings/settings/src/index.toml)） |

## R4 · 核心能力（协议底座、Session V4、LLM 与 Agent Loop）

从已收官的 R3（`010`/`022`/`027`/`032`/`035`/`036`）继续，按冻结 `dsh-v0.2.2-rc.5`（`9c2670d3`）的真实运行与类型依赖闭包自底向上交付 R4 核心能力：首先落地 `R4-A` 核心底座与协议叶子（`util-crypto`/`timeout`/`scope`/`deepseek-llm-api-extensions` → `typert-protocol` → `session-format`），随后进入 `R4-B`（`packages/llm/llm`、`packages/core/system-prompt`、`packages/session/session-projection`、`packages/core/session` 与 `session-persistence` / `session-format-v*` / `session-persistence-jsonl`）及 `R4-C`（`packages/core/agent`、`packages/core/tools`、`packages/llm/llm-deepseek`、`packages/core/agent-loop`）。

### R4-A · 核心底座与协议叶子

| 计划 | 范围 | 签收条件 | 草案状态 |
|---|---|---|---|
| [PLAN-043](../plans/archived/043-dsh-r4-core-leaves.md) · R4 核心叶子四件套（UUID/Base64、Timeout、Scope 与 DeepSeek 扩展注册表） | `packages/util/{crypto,timeout}/src/index.ts` + `packages/core/scope/src/{index,store}.ts` + `packages/llm/deepseek-llm-api-extensions/src/{types,index}.ts`（前置 `010`, `027`） | 4 包 6 源文件纯 Auto 对齐（含 `scope` 拆环、`AbortSignal`/虚拟时钟、`ScopedLayers` 回滚与 `acceptAll` 事务）、5 份 Vitest 合计 `60/60` 与双端轨迹全同 | 已完成（[交付报告](../reports/043-dsh-r4-core-leaves.md) · [复审](../reviews/043-dsh-r4-core-leaves.md) · [crypto](../../upstream/maps/packages/util/crypto/src/index.toml) / [timeout](../../upstream/maps/packages/util/timeout/src/index.toml) / [scope](../../upstream/maps/packages/core/scope/src/index.toml) / [store](../../upstream/maps/packages/core/scope/src/store.toml) / [ext-types](../../upstream/maps/packages/llm/deepseek-llm-api-extensions/src/types.toml) / [ext](../../upstream/maps/packages/llm/deepseek-llm-api-extensions/src/index.toml)） |
| [PLAN-044](../plans/archived/044-dsh-typert-protocol.md) · Typert 协议与远程资源描述 | `packages/typert/protocol/src/*.ts`（8 文件；前置 `027`, `034`, `043`） | 序列化、OwnedValue、Principal、RemoteInfo/Error/Access 与 Zod-equivalent 契约双端对齐 | 已完成（[交付报告](../reports/044-dsh-typert-protocol.md) · [复审](../reviews/044-dsh-typert-protocol.md) · [index](../../upstream/maps/packages/typert/protocol/src/index.toml) / [remote-info](../../upstream/maps/packages/typert/protocol/src/remote-info.toml) / [json-value](../../upstream/maps/packages/typert/protocol/src/json-value.toml) / [remote-error](../../upstream/maps/packages/typert/protocol/src/remote-error.toml)） |
| [PLAN-045](../plans/archived/045-dsh-session-format.md) · Session Format 格式基础包 | `packages/session/session-format/src/*.ts`（8 文件；前置 `036`） | JSONL 帧编解码、链式游标、目录校验、文件名与错误类双端对齐 | 已完成（[交付报告](../reports/045-dsh-session-format.md) · [复审](../reviews/045-dsh-session-format.md) · [catalog](../../upstream/maps/packages/session/session-format/src/catalog.toml) / [chain](../../upstream/maps/packages/session/session-format/src/chain.toml) / [json](../../upstream/maps/packages/session/session-format/src/json.toml) / [filename](../../upstream/maps/packages/session/session-format/src/filename.toml)） |

### R4-B · LLM 与会话底座

| 计划 | 范围 | 签收条件 | 草案状态 |
|---|---|---|---|
| [PLAN-046](../plans/archived/046-dsh-llm-foundation.md) · `@deepseek-ai/dsh-llm` 底座叶子与校验策略（第 1/3 片） | `packages/llm/llm/src/{types,brand,api-key,attribution,call-config,error,adapter-failure,retry-policy}.ts`（8/13 文件；前置 `002`, `010`, `022`, `027`, `034`, `036`, `043`） | 品牌 ID、API Key 校验、归因头与 RFC 9110 后缀、调用配置相等与身份标记、53 项错误码/模式识别/`errorChain`/宿主数据描述符归一化及 `RetryPolicySchema` + `resolveRetryPolicy`（`50/50` Vitest 与双端轨迹全同） | 已完成（[交付报告](../reports/046-dsh-llm-foundation.md) · [复审](../reviews/046-dsh-llm-foundation.md) · [retry-policy](../../upstream/maps/packages/llm/llm/src/retry-policy.toml) / [error](../../upstream/maps/packages/llm/llm/src/error.toml) / [adapter-failure](../../upstream/maps/packages/llm/llm/src/adapter-failure.toml) / [attribution](../../upstream/maps/packages/llm/llm/src/attribution.toml)） |
| [PLAN-047](../plans/archived/047-dsh-llm-streaming.md) · `@deepseek-ai/dsh-llm` 消息、内容块与流式聚合（第 2/3 片） | `packages/llm/llm/src/{content,message,assembler,assistant-stream}.ts`（4/13 文件；前置 `046`） | 内容块校验、消息构造、流式块聚合与 `assistant-stream` 语义双端对齐（`112/112` Vitest 与双端轨迹全同） | 已完成（[交付报告](../reports/047-dsh-llm-streaming.md) · [复审](../reviews/047-dsh-llm-streaming.md) · [assistant-stream](../../upstream/maps/packages/llm/llm/src/assistant-stream.toml) / [assembler](../../upstream/maps/packages/llm/llm/src/assembler.toml) / [content](../../upstream/maps/packages/llm/llm/src/content.toml) / [message](../../upstream/maps/packages/llm/llm/src/message.toml)） |
| [PLAN-048](../plans/archived/048-dsh-llm-index.md) · `@deepseek-ai/dsh-llm` 服务注册、拓扑路由与入口桶（第 3/3 片） | `packages/llm/llm/src/index.ts`（1/13 文件；前置 `047`） | 闭合 `dsh-llm` 13/13，`assertUsableApiKey`、`service.spec.ts`、`topology.spec.ts` 等全绿（`139/139` Vitest 与双端轨迹全同） | 已完成（[交付报告](../reports/048-dsh-llm-index.md) · [复审](../reviews/048-dsh-llm-index.md) · [映射](../../upstream/maps/packages/llm/llm/src/index.toml)） |
| [PLAN-049](../plans/archived/049-dsh-system-prompt.md) · `@deepseek-ai/dsh-system-prompt` 系统提示词装配、作用域覆盖与工具排序 | `packages/core/system-prompt/src/index.ts`（1/1 文件；前置 `010`, `022`, `027`, `043`, `048`） | `SECTION_ORDERS`/`CONTEXT_ORDERS`、严格 `{{var}}` 插值、`toolOrder` 稳定排序、P1-1 变更回滚、作用域覆盖与 `refreshContext` 全绿（`87/87` Vitest 与双端轨迹全同） | 已完成（[交付报告](../reports/049-dsh-system-prompt.md) · [复审](../reviews/049-dsh-system-prompt.md) · [映射](../../upstream/maps/packages/core/system-prompt/src/index.toml)） |
| [PLAN-050](../plans/archived/050-dsh-session-core.md) · `@deepseek-ai/dsh-session` 底座类型、范围编码、请求头、工具历史、尾修复与分叉（第 1/3 片） | `packages/core/session/src/{known-event-types,types,seq-ranges,request-header,tool-history,repair,fork}.ts`（7/10 文件；前置 `010`, `022`, `027`, `034`, `036`, `048`） | `SessionId`/`SessionSeq`/`SessionLogOffset`、`KNOWN_SESSION_EVENT_TYPES`、`encodeSeqRanges`/`decodeSeqRanges`、`canonicalHeader`/`headerEquals`/`foldRequestHeader`、`ToolHistoryProjection`、`ToolCallRecovery`/`openTurnClosers`/`interruptedTurnClosers`、`buildForkSeed` 全绿（`41/41` Vitest 与双端轨迹全同） | 已完成（[交付报告](../reports/050-dsh-session-core.md) · [复审](../reviews/050-dsh-session-core.md) · [映射](../../upstream/maps/packages/core/session/src/repair.toml)） |
| [PLAN-051](../plans/archived/051-dsh-session-surface.md) · `@deepseek-ai/dsh-session` Surface 视图、元数据校验、投影与增量管理器（第 2/3 片） | `packages/core/session/src/surface.ts`（1/10 文件；前置 `050`） | `isSurfaceEligibleType`/`isSurfaceEvent`/`isAppendSurfaceEvent`/`isReplacementSurfaceEvent`、`deriveEventMessage`、`validateSessionEventData`、`validateSurfaceMetadata`、`foldSurface`、`SurfaceManager` 全绿（`75/75` Vitest 与双端轨迹全同） | 已完成（[交付报告](../reports/051-dsh-session-surface.md) · [复审](../reviews/051-dsh-session-surface.md) · [映射](../../upstream/maps/packages/core/session/src/surface.toml)） |
| [PLAN-052](../plans/archived/052-dsh-session-index.md) · `@deepseek-ai/dsh-session` 会话核心、存储服务与入口桶（第 3/3 片） | `packages/core/session/src/{preparation,index}.ts`（2/10 文件；前置 `050`, `051`） | 闭合 `dsh-session` 10/10：`Session`/`SessionStore`/`SessionPreparation`/`SessionForkError`、插件记录、回滚与作用域派发、`flush` 与剩余 15 份 Vitest 全绿（`475/475`；整包 `591/591`） | 已完成（[交付报告](../reports/052-dsh-session-index.md) · [复审](../reviews/052-dsh-session-index.md) · [映射](../../upstream/maps/packages/core/session/src/index.toml)） |
| [PLAN-053](../plans/archived/053-dsh-session-projection.md) · `@deepseek-ai/dsh-session-projection` 会话投影注册表、驱动引擎与检查点恢复 | `packages/session/session-projection/src/{types,index}.ts`（2/2 文件；前置 `010`, `022`, `027`, `036`, `050`, `051`, `052`） | `SessionProjectionRegistry`、`register`（可调用 Promise 与引用计数）、`drive`（`Object.is` 门控与 `finally` 事件通知）、`snapshot`/`cachedSnapshot`/`summaryKeys`/`checkpoint`/`restoreFloor`/`viewCheckpoint`/`restore`/`hydrate` 与 4 份 Vitest 全绿（`81/81`） | 已完成（[交付报告](../reports/053-dsh-session-projection.md) · [复审](../reviews/053-dsh-session-projection.md) · [映射](../../upstream/maps/packages/session/session-projection/src/index.toml)） |
| [PLAN-054](../plans/archived/054-dsh-session-persistence.md) · `@deepseek-ai/dsh-session-persistence` 持久会话存储抽象、错误契约与存储校验 | `packages/session/session-persistence/src/{revision,errors,handle,storage-contract,index}.ts`（5/5 文件；前置 `010`, `022`, `027`, `034`, `036`, `050`, `051`, `052`） | `SessionPersistence`、`SessionPersistenceRevision`、8 项错误类与 `sessionFormatVersionRefusal`、`assertStoredId`/`assertVersion`/`validateStoredEvents`/`materializeCreateHeader`/`materializeAppendBatch`/`assertContiguous` 与 `storage-contract.spec.ts` 全绿（`18/18`） | 已完成（[交付报告](../reports/054-dsh-session-persistence.md) · [复审](../reviews/054-dsh-session-persistence.md) · [映射](../../upstream/maps/packages/session/session-persistence/src/index.toml)） |

### R4-C · Agent、工具与循环

| 计划 | 范围 | 签收条件 | 草案状态 |
|---|---|---|---|
| [PLAN-055](../plans/archived/055-dsh-agent-core.md) · `@deepseek-ai/dsh-agent` 类型、消费统计、归档准入、派发器、边界投影与模型选择（第 1/2 片） | `packages/core/agent/src/{types,runtime-types,archive-admission,consumed-work,dispatch,projection,model-selection}.ts`（7/8 文件；前置 `010`, `022`, `027`, `034`, `036`, `043`, `046`, `048`, `052`, `053`） | `installTurnArchiveAdmission`、`foldConsumedWork`、`agentCarrier`/`agentEvents`/`emitAgentEvent`/`assembleContextFor`、`turnBoundaryProjectionDefinition`、`modelSelectionProjectionDefinition`、`AgentModel`、`installModelSelection` 与 3 份 Vitest 合计 `22/22` 全绿 | 已完成（[交付报告](../reports/055-dsh-agent-core.md) · [复审](../reviews/055-dsh-agent-core.md) · [model-selection](../../upstream/maps/packages/core/agent/src/model-selection.toml) / [dispatch](../../upstream/maps/packages/core/agent/src/dispatch.toml) / [consumed-work](../../upstream/maps/packages/core/agent/src/consumed-work.toml) / [archive-admission](../../upstream/maps/packages/core/agent/src/archive-admission.toml) / [projection](../../upstream/maps/packages/core/agent/src/projection.toml)） |
| [PLAN-056](../plans/archived/056-dsh-agent-index.md) · `@deepseek-ai/dsh-agent` 服务注册表、发起者异步边界与入口桶（第 2/2 片） | `packages/core/agent/src/index.ts`（8/8 闭合）+ `vendor/cordis` ALS/branded-Promise 原语（前置 `010`, `022`, `026`, `027`, `034`, `036`, `043`, `046`, `048`, `052`, `053`, `055`） | `AgentRegistry`、Typert lookup/context、发起者 `AsyncLocalStorage` 异步隔离与排水、`enter`/`announce`/`register`/`setFactory`/`create`/`resume` 与 2 份 Vitest 合计 `28/28` 全绿 | 已完成（[交付报告](../reports/056-dsh-agent-index.md) · [复审](../reviews/056-dsh-agent-index.md) · [index](../../upstream/maps/packages/core/agent/src/index.toml)） |

## 依赖驱动的后续批次

以下是后续阶段。以 023、027 及 R3-A 的依赖清单、实际消费者与未验用例确定下批范围，再分配编号。

| 阶段 | 从下到上 | 交付验证 |
|---|---|---|
| R2-C · Cordis（已完成：`PLAN-024`～`027`） | 按运行时依赖环组织实施，单列类型与可选依赖 | 已交付并落地 `main`：全部 9 个源文件、`service` 与 `index` 28 项导出及 `cordis-core-lifecycle.spec.ts` 12/12 通过 |
| R3-A · 装配底座（已完成：`PLAN-028`～`032`） | `vendor/` 的 loader、group、timer、logger-console、include 全 5 包 17 文件（R3-B：`app-boot` / `cmdline` / `settings` 待立项） | R3-A 全部 5 项已通过独立复审并快进合入 `main`；R3-B 衔接未修改的 DSH 配置与最小已移植服务完成组装，整套 headless 激活待 R5 |
| R4 · 核心能力 | 依赖图中的其余工具、Session V4、请求投影、LLM 类型和适配器、工具执行器与策略、ReactLoopAgent | 同一会话双向续读；同一模型流、错误、并发工具和取消序列逐分支一致。每个上游文件有移植或明确缺口记录 |
| R5 · CLI | 补齐 base 与 headless 的真实依赖闭包、启动参数、配置与输出投影 | 原脚本替换可执行文件跑通。比较 stdout、stderr、退出码和工作目录副作用。启动 CLI 同负载能效对照 |
| R6 · 扩展与客户端 | 按官方包实际依赖接入工具、审批、上下文、Skills、MCP、子 Agent、SDK、ACP 等。处理客户端、桌面宿主及平台模块 | 原始扩展配置、前后端协议与真窗用例可重放。桌面与后端分别测量。R5 用到的包随 R5 提前交付 |
| R7 · 发布和跟踪 | Windows、Linux、macOS 分平台验证，固定上游更新演练 | 每个平台给出兼容矩阵、未覆盖范围、性能和能耗原值、依赖与许可证。按提交差异完成一次移植更新和回归 |

<a id="history"></a>
<a id="m1--windows-原生-headless-闭环"></a>
<a id="m2"></a>

## M0 · 原型与取消记录

- 原 M1 的 Windows headless 闭环归为 M0。旧 [108](../plans/archived/pre-dsh/108-native-harness-host.md)、[109](../plans/archived/pre-dsh/109-native-harness-agent-loop.md)、[110](../plans/archived/pre-dsh/110-native-harness-session-store.md)、[111](../plans/archived/pre-dsh/111-native-harness-ape-tools.md) 已按当时的原型契约交付。五套测试 72 项通过，使用本机模型。原型成绩单见 [111 报告](../reports/111-native-harness-ape-tools.md#实测)。
- 原 M2 的 [112](../plans/archived/pre-dsh/112-native-harness-service-registry.md)、[113](../plans/archived/pre-dsh/113-native-harness-model-providers.md)、[114](../plans/archived/pre-dsh/114-native-harness-tool-registry.md)、[115](../plans/archived/pre-dsh/115-native-harness-agent-scheduling.md)、[116](../plans/archived/pre-dsh/116-native-harness-native-io-benchmark.md)、[117](../plans/archived/pre-dsh/117-native-harness-interactive-cli.md)、[118](../plans/archived/pre-dsh/118-native-harness-workspace-tools.md)、[119](../plans/archived/pre-dsh/119-native-harness-autoui-desktop.md) 于 2026-12-13 依用户决定全部取消，均未实施。原路线其余候选由 R1～R7 取代。
- 历史序列固定在 [pre-dsh](../plans/archived/pre-dsh/) 下，保留原始编号。原型计划引用请写“旧 PLAN-编号”并附路径。新一代工作树和计划沿用仓库命名约定。旧产品默认入口切换、旧数据迁移及 auto-ai 回迁另行决策。
