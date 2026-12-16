# 014 · Auto Musk — DeepSeek Harness 源码级原生移植设计

> 2026-12-13 · 用户已确认产品方向。交付进度以[移植路线](../roadmaps/native-harness.md)为准。本文取代 `bd57a20` 的架构参考方案。新一代从 PLAN-001 起算。

## 1. 最高设计原则

**以固定版本 DSH 的源码、配置、测试和实际行为定义产品。逐模块、逐符号、逐分支移植到 Auto，在功能相同的条件下验证并强化 Auto 语言与标准库，衡量原生程序的能效。**

- 产品功能、模块职责、默认值、操作流程和兼容格式服从上游。实现保留数据结构、复杂度、状态迁移、求值及副作用顺序。遇到矛盾先在冻结版本复现，记录源码和实测的分歧，禁止用本地偏好补定义。
- Auto 源是产品逻辑的维护入口。通用缺口优先补在适当的 Auto 层。语言扩展须符合 Auto 的类型、所有权和运行时设计。复杂且短期无法补齐的能力才考虑通过窄 FFI 绑定成熟 Rust 库。详见 §4。
- 短期产品差异集中在启动、CPU、内存、磁盘和能耗。新工作模式与功能实验归新版 auto-forge。Pi、旧 Musk、auto-plan、aaid 和 APE 都不能改变 DSH 的默认语义或扩充首轮范围。
- 按包和版本声明兼容范围。缺模块、跳过上游测试、单向读取或未解释差异都必须逐项可见。只有同一发布范围全部通过，才能宣称该范围实现一比一复刻。

## 2. 冻结版本与移植单位

| 项目 | 权威输入 |
|---|---|
| DSH | [dsh-v0.2.2-rc.5](https://github.com/deepseek-ai/deepseek-harness/tree/dsh-v0.2.2-rc.5) · `9c2670d3bce5275e0d1610272958121af87787bb` |
| 本地源 | `D:/github/deepseek-harness` 的 Git 对象。按提交取文件，执行使用固定提交的隔离副本。当前分支可能领先于 RC |
| 依赖与构建 | `pnpm-workspace.yaml`、`pnpm-lock.yaml`、各级 package.json、tsconfig、实际构建和测试命令。记录 Node、pnpm、Auto、Rust 及平台身份 |
| 许可来源 | 根 LICENSE 与各 vendor 的 LICENSE、第三方声明分别随对应移植内容保留。CosmoKit 和 Cordis 按各自来源登记 |

按 RC 的 workspace 路径匹配到 397 份成员清单，包括 packages 374、apps 5、vendor 9、native 6，另有 benchmarks、website、python/sdk-runtime 各一份。这是清点范围。运行闭包按入口和 profile 求得。打包、测试、类型、运行时、动态注入和平台条件边分别登记，防止把 peer 声明误当成启动依赖。

### 2.1 文件、符号和修改的对应

- 仓库根镜像上游相对目录，例如 `packages/util/deque/src/index.ts` 对应 `packages/util/deque/src/index.at`，`vendor/cosmokit/src/volatile.ts` 对应 `vendor/cosmokit/src/volatile.at`。测试保留上游用途和相对位置。包清单、YAML、JSON、默认提示与测试夹具使用上游输入。Auto 构建描述独立放置。
- 逐文件登记提交、Git blob、许可证、导出与私有符号、调用者、来源测试及目标路径。保留原名，遇到 Auto 命名、模块或保留字限制时建立可反查映射。泛型、重载、别名、回调、闭包、析构、异常链及控制流均在复审范围。
- 以原实现为初版。跨文件合并、替代算法、删掉低频分支或引入新的默认策略都会破坏后续机械同步。语言表达允许改变语法和表示方式，必须证明外部契约、执行次序和资源所有权等价。
- 先读取静态导入、再导出、动态加载和配置注入，按运行依赖从叶子向上。循环依赖收成一个强连通分量，先定内部类型和初始化顺序，再一起验收。禁止用预设返回值伪造依赖已完成。

#### 已移植模块记录

> 2026-12-14 追加复核。下表记录各次交付时跑过的范围。针对 005～010 的新差分样例、成本与资源证据见[源码等价复核](../reviews/r2-a-port-audit.md)。整体一比一兼容待 011～017 补验。双端结果需同一观测量、同一类型和完整用例集；函数返回相同不能证明引用相同。运行时独有的指标由实际操作计数及进程测量签收。

| 上游模块 | 目标模块 | 状态 / 实测范围 | 符号映射与报告 | 语言缺口闭环（AC-01～03） |
|---|---|---|---|---|
| `packages/util/deque/src/index.ts` | [`packages/util/deque/src/index.at`](../../packages/util/deque/src/index.at) | 已实测对照（Win64 A2R 原生、7/7 RC Vitest + 8 组逐步轨迹全同） | [符号映射](../../upstream/maps/packages/util/deque/src/index.toml) · [交付报告](../reports/001-dsh-deque.md) | 已于 `auto-lang` 补齐：多模块泛型 `type`/`enum`、`dynamic == dynamic` 引用身份（`Rc::ptr_eq`）、`List<?T>.push/set(None)`、`List.same_ref`、`List` 字段共享别名与 `expr.list_same_ref` schema |
| `packages/util/error/src/index.ts` | [`packages/util/error/src/index.at`](../../packages/util/error/src/index.at) | 已实测对照（Win64 A2R 原生、2/2 RC Vitest + 5 组跨模块轨迹全同） | [符号映射](../../upstream/maps/packages/util/error/src/index.toml) · [交付报告](../reports/002-dsh-harness-error.md) | 已于 `auto-lang` 补齐：`#[readonly]` 字段编译期只读属性（`source.immutable-field`）、`spec` 跨 span 无关类型比较、`auto-packages` `pub spec` / super-spec / 跨模块重导出与 witness 枚举物化 |
| `vendor/cosmokit/src/misc.ts` | [`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at) | 已实测对照（Win64 A2R 原生、`tsc` TS 类型正反探针 + 5 组 / 25 步动态对象与描述符轨迹全同） | [符号映射](../../upstream/maps/vendor/cosmokit/src/misc.toml) · [交付报告](../reports/003-dsh-cosmokit-misc.md) | 已于 `auto-lang` 补齐：`CreateClosure` `CaptureMode::Move` 共享捕获 `Ty::Dyn \| Ty::Object \| Ty::Nil`（`Rc` via `a2x_dyn_share`）与 `CallClosure` Owned 值拷贝、`infer_closure_expr` 用户定义 `record`/`variant` 静态与实例方法及变体臂返回类型推断；记录型态差异见 `misc.toml` `[gaps]` |
| `vendor/cosmokit/src/volatile.ts` | [`vendor/cosmokit/src/volatile.at`](../../vendor/cosmokit/src/volatile.at) | 已实测对照（Win64 A2R 原生、1/1 RC Vitest `-t` 共享容器/环 + `tsc` 类型正反探针 + 5 组 / 8 步跨模块与稀疏快照轨迹全同） | [符号映射](../../upstream/maps/vendor/cosmokit/src/volatile.toml) · [004 报告](../reports/004-dsh-cosmokit-volatile.md) · [012 报告](../reports/012-dsh-set-sparse.md) | 纯 Auto 复用 `misc.at` 容器堆索引；PLAN-012 修正 `snapshot_inner` 数组分支预分配 `JsVal.of_sparse_array(n)` 仅对 `arr_has_slot(i)` 递归、补充 `misc.at` `own_enumerable_string_keys()` 数组槽位枚举与 `volatile_visit` 空洞跳过，使 `[,1]` 与 `[undefined,1]` 快照完全对齐（消除第 7 项审计反例） |
| `vendor/cosmokit/src/array.ts` | [`vendor/cosmokit/src/array.at`](../../vendor/cosmokit/src/array.at) | 已实测对照（Win64 A2R 原生、`tsc` 类型正反探针 + 4 组 / 6 步集合/NaN/-0/稀疏槽/splice 轨迹 + 256..2048 线性复杂度与碰撞强制全同） | [符号映射](../../upstream/maps/vendor/cosmokit/src/array.toml) · [005 报告](../reports/005-dsh-cosmokit-array.md) · [012 报告](../reports/012-dsh-set-sparse.md) | 纯 Auto；PLAN-012 为 `array_union`/`deduplicate` 落地纯 Auto 分离链接 `SvzSet`（`svz_hash` 区分 `NaN`/±0 规范化/bool/int/str/全局与唯一 Symbol/`container_id`），保持 `contain`/`intersection`/`difference` 原 `every`/`filter`/`includes` 路径；`union` 映射 `array_union` |
| `vendor/cosmokit/src/string.ts` | [`vendor/cosmokit/src/string.at`](../../vendor/cosmokit/src/string.at) | 已实测对照（Win64 A2R 原生、Node `--experimental-transform-types` + `tsc` 类型正反探针 + 4 组 UTF-16/孤立代理项/18 项 JS 数值属性键/路径/logger + `index.at` 真别名单符号身份实测全同） | [符号映射](../../upstream/maps/vendor/cosmokit/src/string.toml) · [006 报告](../reports/006-dsh-cosmokit-string.md) · [013 报告](../reports/013-dsh-string-identity.md) | 已于 `auto-lang` (`2a98ed8b7a`) 修复 `lower_coll.rs` 借用 `Str` 形参问题；PLAN-013 区分别名身份与行为等价（`index.at` 使用 `pub use string.camel_case as camelize` / `pub use string.param_case as hyphenate` 编译为单符号，TS 单独 `===` 断言），补齐 ES262 `js_number_to_string`（-0/NaN/±Infinity/`e+21`/`e-7`）与 `*_utf16` 孤立代理项实测；Auto 无一等函数值比较（`source.module-symbol`/PLAN-964）与递归字面量类型保留边界见 `string.toml` `[gaps]` |
| `vendor/cosmokit/src/time.ts` | [`vendor/cosmokit/src/time.at`](../../vendor/cosmokit/src/time.at) | 已实测对照（Win64 A2R 原生、Node `--experimental-transform-types` + `tsc` 类型正反探针 + 4 组时钟/日历边界/亚秒精度/无效日期/`format`/`template` + `UTC`/`Asia/Shanghai`/`America/New_York` DST 分进程实测全同；闭合审计反例 #1～#3） | [符号映射](../../upstream/maps/vendor/cosmokit/src/time.toml) · [007 报告](../reports/007-dsh-cosmokit-time.md) · [014 报告](../reports/014-dsh-time-precision.md) | 已于 `auto-lang` (`0ae057c868`) 补齐 `a2x_sys_info_i32(2)` 真实 OS 时区偏移；PLAN-014 新增纯 Auto `DateNumber`（无效日期保留 `"NaN"`）、ES262 `TimeClip`（`±8.64e15`）与 `js_number_to_string`（`1.5ms`/`-0.125ms`/`-0->0ms`）、`template` 无效日期分量求值（`"NaN-NaN"`）、`YYYY`/`YYYY-MM` 解析及 `env_get_w16` 真实进程 `TZ`/`LANG` 采集与美东夏令时计算（去掉 `Math.trunc` 与 `"locale_tag_present":true` 常量）；未映射 IANA TZ 库与英文自然语言日期保留缺口见 `time.toml` `[gaps]` |
| `vendor/cosmokit/src/types.ts` | [`vendor/cosmokit/src/types.at`](../../vendor/cosmokit/src/types.at) | 已实测对照（全文件：Win64 A2R 原生、Node `--experimental-transform-types` + 2 份 `tsc` 类型正反探针 + RC Vitest `scripts/volatile-config.spec.ts` lines 99 & 133 [共 17 项] + PLAN-008/009/015/016 各 4 组及双环境 256 字节/O(1) 图缓存/可执行访问器/RFC 5952 IPv6 + RFC 3492 IDNA URL/Loader/Schemastery 轨迹全同；闭合全部 7/7 审计反例 #1～#7） | [符号映射](../../upstream/maps/vendor/cosmokit/src/types.toml) · [008 报告](../reports/008-dsh-cosmokit-binary.md) · [009 报告](../reports/009-dsh-cosmokit-clone-equality.md) · [015 报告](../reports/015-dsh-binary-edge.md) · [016 报告](../reports/016-dsh-graph-fidelity.md) | PLAN-008 于 `auto-lang` (`35384d8011`) 修复 `Move` 闭包捕获 `Str` 与 `CallClosure` 字面量提升；PLAN-009 完成 URL/访问器描述符/稀疏数组与第 99/133 行 Vitest 接回；PLAN-015 补齐 Node Buffer URL-safe base64 vs WHATWG `atob` 及无 Buffer `parseInt(pair, 16)` hex；PLAN-016 将 `clone` 引用缓存与 `deepEqual` 祖先集从 `find_int_idx` 线性扫描升级为 O(1) 分离链接哈希表（`RefIdMap`/`IntIdSet`，256～2048 节点均值 `< 2.5`）、于 `misc.at` 落地可执行访问器表（`register_getter_*`/`register_setter_backing`、`this=receiver`、独立写入与抛错传播，替换 `clone-equality.spec.at` 原静态计数），并补齐 `normalize_url_href` RFC 5952 IPv6（含 IPv4 嵌入与单零不压缩）、RFC 3492 IDNA Punycode、默认端口及路径空段保留（闭合审计反例 #6 `url_ipv6_eq`） |
| `vendor/cosmokit/src/index.ts` | [`vendor/cosmokit/src/index.at`](../../vendor/cosmokit/src/index.at) | 已实测对照（Win64 A2R 原生、Node `--experimental-transform-types` + `tsc` 含 `Promisify`/`MaybeArray`/`Get`/`Extract`/`Intersect` 全类型正反探针 + `vendor/cosmokit/pac.at` 原仓包布局独立消费者 + 40 项运行时桶导出/双独立消费者包共享与交错生命周期/3×1000+正对照安全点回收/代际防复用悬垂句柄/原型访问器视图闭包全边可达 + Windows 工作集/专用字节分阶段实测 + R2-A 7/7 反例与 001～010 全绿） | [符号映射](../../upstream/maps/vendor/cosmokit/src/index.toml) · [010 报告](../reports/010-dsh-cosmokit-index.md) · [017 报告](../reports/017-dsh-package-lifetime.md) | 纯 Auto `pub use` 桶模块导出全 40 个运行时键值与 `Never`/`ExtractResult`/`MaybeArray`/`Promisify` 等完整类型；于 `auto-lang` (`6108b366fa`) 修复 `lower_coll.rs` 模块全局 `List` 就地借用；PLAN-017 在 `misc.at` 落地 `_js_slot_gen` 代际防悬垂句柄、`js_root_scope_enter`/`pin`/`exit`、`js_heap_safepoint` 与 `ACC_GET_CONST` 可达边，移除探针 `flat_live`/`slots_reused` 常量占位，并以外部 Windows `GetProcessMemoryInfo` 实测分阶段工作集；跨包 `dep cosmokit` (`Text/source.unsupported`) 边界登记于 `index.toml` `[gaps]`；R2-A 七个源文件及补差全部闭合交接 R2-B (`PLAN-018`) |
| `vendor/schemastery/src/index.ts`（全文件，PLAN-018/019/020/021/022） | [`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at) | 已实测对照（Win64 A2R 原生、Node/RC ESM loader + `tsc` 双端对照 + RC Vitest `scripts/volatile-config.spec.ts` 17/17、`vendor/schemastery/pac.at` `dep "cosmokit"` 真实跨包编译与消费、V-01～V-05 含 `019`/`020`/`021`/`022` 变异负控与真实 Config JSON 往返全绿） | [符号映射](../../upstream/maps/vendor/schemastery/src/index.toml) · [018 报告](../reports/018-dsh-schema-core.md) · [019 报告](../reports/019-dsh-schema-primitives.md) · [020 报告](../reports/020-dsh-schema-compose.md) · [020 复审](../reviews/020-dsh-schema-compose.md) · [021 报告](../reports/021-dsh-schema-roundtrip.md) · [021 复审](../reviews/021-dsh-schema-roundtrip.md) · [022 报告](../reports/022-dsh-schema-volatile.md) · [022 复审](../reviews/022-dsh-schema-volatile.md) | PLAN-018 落地构造/全局 `uid`/`extend`/`resolve`/callable/`ValidationError`/`~standard`；PLAN-019 在 `cosmokit.index` 新增 `JS_FLOAT`/`JS_POS_INF`/`JS_NEG_INF`（`_js_floats: List<f64>` 存储）/built-in ctor/prototype/getter，纯 Auto 实现 `from`/`never`/`const`/`string`（UTF-16 + 回溯 ECMA RegExp `i/m/s/u/y`）/`number`（精确 `decimalShift` 与 `isMultipleOf` 无近似容差）/`natural`/`percent`/`boolean`/`bitset`（32 位有符号补码、`default` 省略 `adapted`）/`function`/`is` 与元数据格式器；PLAN-020 在 `cosmokit.index` 新增 `of_date_ms64`/`date_ms64`/`parse_iso_date`（`clone`/`deepEqual` 保留 64 位时间戳），纯 Auto 以显式 `ResolveFrame` 状态机实现 `array`/`dict`/`tuple`/`object`/`union`/`intersect`/`transform`/`date`/`regExp`/`arrayBuffer`/`set`/`push`/`property`/`merge_objects`（覆盖两次回调写回、`adapted=0` vs `undefined`、`union` 无预深拷贝变异可见、`intersect` 先到先得与 strict 分支、`Uint8Array` 非零 `byteOffset` 视图切片）；PLAN-021 落地两遍 `refs` 还原、RFC 8259 `js_json_parse`、`to_json`/`schema_to_json_with_lazy`、`schema_lazy`/`FR_LAZY`、`simplify`（`dict` 保留 `null` vs `object` 省略）、`i18n`/`merge_desc`/`get_inner`/`extract_keys` 及 `deprecated`/`experimental`/`description`/`comment`/`link_url`/`disabled`/`collapse`/`hidden`（保留 `dynamic_js_function_eval` 无 JIT `eval` 显式缺口）；PLAN-022 落地 `Schema.volatile()`（`TypeError`）、双态 `(schema, blocked)` `validate_volatile_schema`、`checked_volatile` 先于 `ignore`/nullable、`FR_RESOLVE` phase 4 `create_volatile`、`FR_OBJECT` autofix 重包装、`FR_LAZY` 水合后 `blocked=true` 复检、`simplify` 解包及 `TypedSchema.call_volatile` 模式类型投影（联验 `scripts/volatile-config.spec.ts` 17/17 含第 99 行真实 Config、16 项直覆及第 67 行 `role` 半程交接 023），移除 `[deferred]` 全文收口为 `status = "ported"` |
| `packages/settings/settings/src/redact.ts`（+ `src/index.ts` 脱敏桶导出，PLAN-023） | [`packages/settings/settings/src/redact.at`](../../packages/settings/settings/src/redact.at) | 已实测对照（Win64 A2R 原生、Node/RC ESM loader 测齐直接与 `@deepseek-ai/dsh-settings` 桶导入 + `tsc` 类型正反探针 + RC Vitest `redact.spec.ts` 9/9 + `scripts/volatile-config.spec.ts` 17/17 第 67 行闭环、`packages/settings/settings/pac.at` 真实跨包编译与消费、4 项变异负控及全仓 `test_dsh_*.py` 124/124 全绿） | [符号映射](../../upstream/maps/packages/settings/settings/src/redact.toml) · [023 报告](../reports/023-dsh-settings-redact.md) · [023 复审](../reviews/023-dsh-settings-redact.md) | 纯 Auto 落地 `SchemaNode`/`RedactedSecret`/`RedactedValue`/`is_record`/`walk`/`redact_secrets`/`redact_secrets_node`（优先剥离 `meta.role=='secret'`、保留未知键与缺失/错误容器透传、区分 `null`/`false`/`""`/`0` vs `undefined`、`union`/`intersect`/`transform` 全分支折叠、按 `JSON.stringify(path)` 键保持首序并用 `OR` 合并 `set`）与最小 `settings.index` 桶重导出（其余 `SettingsForms`/表单投影留待 R3 Cordis 后）；闭合 `scripts/volatile-config.spec.ts` 全 17/17 归属（零重复计数）并交付下一批 R3 Cordis 依赖表 |
| `vendor/cordis/src/utils.ts`（PLAN-024） | [`vendor/cordis/src/utils.at`](../../vendor/cordis/src/utils.at) | 已实测对照（Win64 A2R 原生、Node/RC ESM loader + `tsc` 类型正反探针 + 4 案 8 步双端轨迹对照全同、`vendor/cordis/pac.at` 仅 `dep "cosmokit"` 经 `cosmokit.index` 消费、4 项变异负控、`$env:TEMP` 独立消费者与 `010`/`017`/`023` 回归全绿） | [符号映射](../../upstream/maps/vendor/cordis/src/utils.toml) · [024 报告](../reports/024-dsh-cordis-utils.md) · [024 复审](../reviews/024-dsh-cordis-utils.md) | 纯 Auto 落地 `DisposableList`（含重复 `push` 末次 `weak_identity_key`、`delete` 仅删末次、逆序 `clear()`）、18 项 `symbols`、`is_constructor`、`join_prototype`、`get_property_descriptor`、`with_props`/`reflect_set`（对齐 ES6 `Reflect.set` 写入 `receiver`）、`get_traceable`/`create_callable` 与 `compose_error`/`build_outer_stack`；于 `misc.at` 扩展 `JS_FUNC` 属性/原型/`fid==2` 写入函数保护与 GC 环标记（不改 40 项桶与槽位布局）；Auto 不支持 `List<fn(...)>` 边界以 `pub spec JsCallable`/`OuterStackFn` 承接并登记于 `utils.toml` `[gaps]` |
| `vendor/cordis/src/context.ts` / `reflect.ts` / `events.ts` / `logger.ts`（PLAN-025） | [`vendor/cordis/src/runtime.at`](../../vendor/cordis/src/runtime.at) + `context.at` / `reflect.at` / `events.at` / `logger.at` | 已实测对照（Win64 A2R 原生、Node/RC ESM loader + `tsc` 类型正反探针 + 4 案 8 步双端轨迹全同、Auto 跨包正反例与 4 项变异负控、`$env:TEMP` 外部消费者及 `010`/`011`/`024` 回归全绿） | [context 映射](../../upstream/maps/vendor/cordis/src/context.toml) · [reflect 映射](../../upstream/maps/vendor/cordis/src/reflect.toml) · [events 映射](../../upstream/maps/vendor/cordis/src/events.toml) · [logger 映射](../../upstream/maps/vendor/cordis/src/logger.toml) · [025 报告](../reports/025-dsh-cordis-core.md) · [025 复审](../reviews/025-dsh-cordis-core.md) | 以无环共享运行时核 `runtime.at` + 4 个 `pub use` 公开门面避开同包循环导入并承接 `Context`（root `_disposables` 清空/`extend` 保留 `symbols.shadow`/`isolate`/`intercept`）、`Reflect`（`is_special_property` 规范整数键/`provide`/`accessor`/`mixin`/`trace`/`bind`/代理陷阱、`utils.at` 扩展 `JsProxyHandler`/`create_proxy`）、`Events`（`is_bailed`/5 模式派发/`next()` 重复保护/`parallel` `AggregateError`/内置监听）与 `Logger`（`c16`/`c256`/`code`/`color`/`format`/`Error.cause`/`AggregateError`/`bufferSize=1000`）；`verify.py` `check_source` 新增 `scc_peer_sources`/`scc_deferred_sources`/`scc_shared_targets` 与 `covered_sources`（保持 `unique_sources` 向后兼容） |
| `vendor/cordis/src/fiber.ts` / `registry.ts`（PLAN-026） | [`vendor/cordis/src/runtime.at`](../../vendor/cordis/src/runtime.at) + [`fiber.at`](../../vendor/cordis/src/fiber.at) / [`registry.at`](../../vendor/cordis/src/registry.at) | 已实测对照（Win64 A2R 原生、`vitest` `cordis-core-lifecycle.spec.ts` `12/12` + `tsc` 类型正反探针 + 4 案 8 步双端轨迹全同、Auto 跨包正反例与 4 项变异负控、`$env:TEMP` 外部消费者及 `010`/`011`/`024`/`025` 回归全绿） | [fiber 映射](../../upstream/maps/vendor/cordis/src/fiber.toml) · [registry 映射](../../upstream/maps/vendor/cordis/src/registry.toml) · [026 报告](../reports/026-dsh-cordis-lifecycle.md) · [026 复审](../reviews/026-dsh-cordis-lifecycle.md) | 闭合 Cordis 6 文件核心 SCC（`scc_deferred_sources = []`），在 `runtime.at` 落地确定性 FIFO `_microtask_q` / `JsPromise`、`FiberState`、`CordisError`、`ValidationError`、`resolve_config`、`Fiber` 异步状态机（`effect`/`effectInertia`/`setupBarrier`、依赖滞留等待与孤立穿透、`update` 发布 4 元守卫）、`RegistryService`（`Object.create(fiber)`+`.then`/忽略 `'apply'`）与 `Inject`（`resolve` 含 `symbols.checkProto` 原型继承与类/方法装饰器）；收口全量闭包为单一 `RuntimeCallable` 与 O(1) MRU 查找，并在 `utils.at` 修复 `DisposableList.bucket_of` `i32` 乘法溢出（`lo = h % 4093; hi = h / 4093`）；`verify.py` `depends_on` 解析并入依赖叶 `scc_peer_sources` |
| 验证驱动与来源合同（工具契约） | [`tools/dsh/verify.py`](../../tools/dsh/verify.py) | 已实测强化（PLAN-011：[合同单测](../../tests/test_dsh_011_verify_contract.py) 4/4 + `001`~`010` 全批 `check-source`/`compare` + `76/76` DSH 单测全绿） | [校验脚本](../../tools/dsh/verify.py) · [PLAN-011 报告](../reports/011-dsh-verify-contract.md) | `parse_trace_output` 按案名顺序、`expected_case_steps` 逐案步序（`001` 含显式 `expected_aux_trace_cases=("t02_equal_content_trace",)`）、必含载荷与 `_strict_json_loads`（拒重复键与非标准 `NaN`/`Infinity`）验真；`first_trace_diff` 递归严格区分 JSON 类型（`bool` vs `int`、`null` vs 缺键、嵌套路径）；`verify_barrel_reexports` 逐条校验子模块 `source_blob` 与子映射 `source_plan` 归属（修复第 2+ 条 `types` 缓存跳过）；`check_source` 支持 `tsconfig.base.json` 工作区包解析与 `type`-only 分离；7 项审计反例保留转交 `012`~`017` 修复 |

### 2.2 跟踪和增量移植

PLAN-001 建立最小机器可读基线。`upstream/dsh.lock` 固定 tag、commit、workspace 与依赖锁的 blob。`upstream/maps/` 按相对源路径保存本地维护的符号和用例对应、语义偏差及所属计划。由 Git 可推导的全量依赖图（含 `unique_source_count` 与工作区包入口边解析）和按路径核对的覆盖统计在验证时生成，避免两份进度表或同源分段（如 `008`/`009` 共享 `types.ts`）重复计数。

升级时先比较旧、新提交的路径和 blob，识别新增、删除、重命名及配置、测试、依赖锁变化。对变更符号反查直接调用者、配置消费者和测试，连同共享依赖的受影响闭包重新运行双端对照。删除项核实剩余消费者后再移除。新版本通过前保留旧锁和旧证据。禁止混用两个版本的代码、样本与测试结果。

## 3. 产品兼容边界

| 层 | 上游实现锚点 | 对照验收 |
|---|---|---|
| 运行基础 | `vendor/cosmokit`、`vendor/schemastery`、`vendor/cordis` | 工具函数、配置引用、Context、Service、注入、事件、Fiber 和 effect 的初始化、作用域及回收顺序 |
| 配置组装 | `vendor/include/src/patch.ts` 的 applyPatches、`packages/boot/app-boot/src/profile.ts` 的 composeEntries | 直接读取原始 package.json、dsh.profile.bundles 和 cordis.patch.yml。逐层比较 insert、覆盖、分组、缺目标警告、解析顺序、最终有效配置及真正挂载的服务 |
| 插件 | `vendor/loader`、`vendor/group`、官方 bundle | 保持包名、配置字段、依赖注入、启停和热更新语义。先移植官方插件。原始第三方 JS 插件直加载另验，未验证时列明缺口。APE 可作为底层承载候选 |
| 会话 | `packages/core/session`、`packages/session/session-persistence-jsonl`、历史格式转换包 | 当前格式 V4。DSH 写入 → Musk 续写 → DSH 再读，并反向测试。比较事件、序号、工具配对、请求投影、修复与拒绝路径。对副本测试损坏与迁移 |
| 模型和循环 | `packages/llm/llm`、`llm-deepseek`、`packages/core/agent-loop/src/agent.ts` | 逐项核对请求、增量、用量、终止原因、attempt、重试、steer、取消和工具批次。ReactLoopAgent 的方法、分支与发布顺序逐项映射 |
| 工具 | `packages/core/tools/src/executor.ts`、`pipeline.ts` 及工具所属包 | 保留原工具名、参数、schema、审批、拒绝次序、并发限制、执行前后策略与结果格式。工具副作用用隔离夹具核实 |
| CLI | `apps/cli`、`packages/bundle/headless/src/json-stream.ts` | 原 flags、环境变量、默认目录、stdin、stdout、stderr 和退出码。原脚本只替换可执行文件，逐条验证 session、status、thinking、text、tool_call、tool_result、final 及错误输出 |
| 桌面与客户端 | `apps/desktop`、`apps/desktop-host`、`apps/web`、`packages/client` | AutoUI 原生承接组件职责、信息层级、操作路径、焦点、快捷键、状态与生命周期。通过同任务真窗与进程树验证。保留 Musk 品牌和可用资源的来源记录 |

端到端固定样本先跑未修改的上游，再用同一份输入运行 Auto。对照实际消费者收到的请求、磁盘记录与终态。时间、临时根和随机 ID 可按事先列明的规则归一化，ID 必须一一映射。默认值、事件顺序、空值与缺字段、数字精度、错误分类和输出字节不能被归一化掩盖。

## 4. Auto 能力缺口与 Rust 边界

按下面顺序做决定，证据随当前计划进入复审。

1. **验证已有能力。** 用最小 Auto 程序覆盖真实调用和失败分支，实测解析、类型、生成、原生链接及执行。优先查语言、标准库与已有绑定。编译器缺陷用简短复现和回归样例定位。
2. **补通用能力。** 容器、流、文件、时间、异步与取消等先评估标准库补充或修订。类型系统、泛型实例化、所有权或代码生成确有缺口时，在 auto-lang 核对设计约束与现有调用者。优先修正已有契约。扩语法或改变既有语义需单独设计评审。JS 特有语义在移植层显式表达。
3. **跨仓闭合。** 在缺口单中记录上游符号和用例、Auto 最小源、编译命令与版本、预期与实际、影响消费者和归属。依赖仓按各自规则立项，在同组兄弟 worktree 验证。上游交付后从 Musk 的真实入口重跑，记录消费提交。其他独立叶子可继续。
4. **例外才用 FFI。** 仅短期无法覆盖的复杂依赖或平台 ABI 可申请。记录候选 Rust 库版本、许可、直接 Auto 方案为何受阻、边界类型、所有权与释放者、错误和 panic 隔离、线程、取消、复制开销、测试、退出条件和替换责任人。业务控制流留在 Auto。若 FFI 只保证行为，明确保留源码移植缺口。

典型判例：Deque 应直接验证 Auto 泛型、引用清理与环形索引。调用 Rust VecDeque 会跳过这一验证。JS 对象隐藏属性可先在移植层表达元数据。操作系统专属的复杂原生能力可评估小型 Rust 绑定。手写 Rust、FFI、自动生成 Rust 与外部进程成本分别记账。Node 仅参与上游对照和开发验证。

## 5. 交付与能效证据

每个切片依次核实源文件与完整测试清单、运行冻结版、执行 Auto 原生测试、执行同输入差分、检查漏符号与漏分支，再由独立复审绑定提交。类型约束用合法与非法调用的编译结果验证，引用身份和资源释放用真实引用及持有者观察。源码没有单测时写双端探针并标明补充来源。缺少任一真实执行端时保留为待验证。

- **移植完整性**按目标源文件、符号、原测试、补充案例和已接入消费者分别报告。前置模块完成与产品可用分开记。新增代码不可因结果相同就跳过算法及生命周期复审。
- **能效**只在相同功能、同版本配置、模型响应、工具数、历史、UI 状态和运行平台下比较。以发布构建交替运行，分冷热缓存，记录样本量、原值、构建和机器身份。统计就绪与首响应、CPU 时间、进程树工作集、安装独占及共享字节、长会话恢复和可实际测量的能耗。物理能耗无设备证据时标未测。
- 第一条等价链路跑通即取基准。性能修改与机械移植分提交，保留优化前后的同输入证据。所有运行依赖与辅助进程都计入。CLI、桌面和后端分别比较，Windows 先行，再在 Linux、macOS 独立签收。

<a id="4-轮次会话与恢复"></a>
<a id="5-ape-承接-dsh-扩展能力"></a>
<a id="61-m2-的源码对照与兼容边界"></a>

## 6. M0 验证原型与历史

原 108～111 的 [harness/](../../harness/README.md) 是 M0 技术原型。保留原有独立构建、命令、代码、测试和交付记录，便于验证工具链、崩溃停点与资源采样。原型的 Atom profile、固定 probe、Musk V1 日志、文件通信和 APE 侧车只约束该原型。复用须在新模块上重新证明对齐。

旧产品继续按已有入口运行。新一代从下层源文件开始，独立构建。原设计与原路线可在 `bd57a20` 读取。历史计划见[旧代归档](../plans/archived/pre-dsh/)，撤销记录见[路线](../roadmaps/native-harness.md#history)。
