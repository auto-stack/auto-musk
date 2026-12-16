# PLAN-024 交付报告 · Cordis 工具底座、可释放列表、代理追踪与错误栈合成

> 2026-12-16。[归档 Plan](../plans/archived/024-dsh-cordis-utils.md) · [独立复审](../reviews/024-dsh-cordis-utils.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-c--cordis-核心运行时与服务模型) · [utils 映射](../../upstream/maps/vendor/cordis/src/utils.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）；源文件 `vendor/cordis/src/utils.ts`（blob `07f52e6477b2ecd7cc402c3025468c959cad7271`，262 行）、包清单 `vendor/cordis/package.json`（blob `1699637857f8fce16fc107544e0745c162ea8e57`）、许可证 `vendor/cordis/LICENSE`（blob `9fdec8c979b135b9433ad31949828f42a8eaa8a6` -> `upstream/licenses/cordis-LICENSE`）。
- **上游静态边**：运行时仅导入 `@deepseek-ai/cosmokit`（`defineProperty`，`depends_on = ["010"]`），类型仅导入 `./index.ts`。

## 交付范围

- **Cordis 工具底座与包边界（[`vendor/cordis/pac.at`](../../vendor/cordis/pac.at) / [`src/utils.at`](../../vendor/cordis/src/utils.at)）**：
  - 仅依赖 `../cosmokit` 并严格经 `cosmokit.index.*` 桶导入（零 `use.rs`、零 `extern "C"`、无 junction/symlink）。
  - 实现 `DisposableList`（`sn` 保序表 + 墓碑 + O(1) `weak_identity_key` 末次 `sn` 索引：重复 `push` 后 `delete(x)` 仅移除末次条目、二次 `delete(x)` 返回 `false`、`clear()` 清空并逆序返回）、`Tracker` 与全 18 个 `Symbol.for('cordis.*')` 全局符号、 `is_constructor`、`join_prototype`、`is_object`、`get_property_descriptor`、`with_props`/`with_prop`、`get_traceable`/`create_traceable`/`create_shadow`/`create_shadow_method`/`apply_traceable`（`defSite` vs `useSite`、只读属性保护、`associate` 转发、`noShadow` 与 `symbols.invoke`）、`create_callable` 与 `compose_error`/`handle_error`/`build_outer_stack`（同步/异步 thenable、非字符串 `stack` 包装、` (<anonymous>)` 折叠与未命中透传）。
- **JsVal 函数与 ES6 `Reflect.set` 底座兼容扩展（[`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at)）**：
  - 在不改动 `cosmokit.index` 40 项桶导出表面与既有容器槽位计数的条件下，为 `JS_FUNC` 补齐自有属性表、`FUNC_*` 类型、原型链读写（`set_proto`/`set_null_proto`/`js_get_prototype_of`）、`weak_identity_key`、GC 环防护及 `set_prop_with_receiver`/`call_accessor_setter`（同时对 `volatile.at` 的 `fid == 2` 无属性写入函数做显式保护）；在 `utils.at` 以 `reflect_set` 对齐 ES6 `Reflect.set(props, prop, value, receiver)` 写入 `receiver` 的真实行为。
- **验证注册（[`upstream/dsh.lock`](../../upstream/dsh.lock)、[`tools/dsh/verify.py`](../../tools/dsh/verify.py)）**：
  - 注册 `[leaves."024"]` 与 `PLAN_SPECS["024"]`（`ts_use_rc_loader=True`、`ts_typeprobe_relaxed_any=True` 对齐 RC `vendor/cordis/tsconfig.json`、`auto_pac_deps` 含 `cosmokit` 与 `cordis`）。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **新增双端探针（TS RC vs Auto A2R）** | `tools/dsh/probes/cordis-utils.ts` vs `vendor/cordis/tests/utils.spec.at` | **`compare 024` `auto_cases=4, traces=8, first_diff=null`**（`vitest=skip(probe)`, `type_probe=0`, `engine="a2r"`, `legacy_dispatches=0`）；覆盖 `DisposableList`、18 项 `symbols`、`isConstructor`/`joinPrototype`/`getPropertyDescriptor`、`withProps` + `Reflect.set` 写穿 + `getTraceable`/`createCallable` 与 `composeError`/`buildOuterStack` |
| **单端对照（TS `tsc` / Auto 跨包 / 变异负控 / 外部包）** | `tools/dsh/probes/cordis-utils-types.ts`、`tests/test_dsh_024_cordis_utils.py`、`T-06` `$env:TEMP` 外部消费者 | `test_dsh_024_cordis_utils.py` **`4/4 OK`**：`check-source 024` 1 正 + 3 负；`tsc` 1 正 + 3 负；Auto 跨包 1 正 + 3 负；4 项变异负控（`clear()` 正序、`generator` 当构造器、`withProps` 拦截 `constructor`、跳过 `(<anonymous>)` 折叠）全触发失败；`T-06` `$env:TEMP` 独立消费实测全过（`engine="a2r"`, `legacy_dispatches=0`） |
| **回归验收（CosmoKit / Settings）** | `check-source` & `compare` `010`/`023`/`024` 与 `test_dsh_010`/`017`/`023` | `010`、`023`、`024` 6 次校验全部退出码 `0`（`023` `vitest=9/9`）；`test_dsh_010` + `017` + `023` **`13/13 OK`** |

## 提交记录（`plan-024-dev`）

| 提交 | 内容 |
|---|---|
| `da10e54` | `dsh(024): port vendor/cordis/src/utils.ts & extend JsVal function prototype support`（13 files, +3629/-42；T-06 复审绑定基线） |
| 后续文档提交 | `T-06` 独立复审报告（[`024-dsh-cordis-utils.md`](../reviews/024-dsh-cordis-utils.md)）、本交付报告、`docs/designs/014-native-harness.md` 与 `docs/roadmaps/native-harness.md` 回标及归档 [`docs/plans/archived/024-dsh-cordis-utils.md`](../plans/archived/024-dsh-cordis-utils.md) |

## Auto 能力边界与 R2-C 下步交接

- **语言能力边界记录**：Auto 当前在函数参数支持 `fn(...)`（如 `compose_error(callback fn(StackInfo) JsVal, ...)`），但尚未支持 `List<fn(...)>` / 结构体字段 / 返回值位置使用 `fn(...)` 与 `!expr.a().b()` 链式取反，已登记于 [`utils.toml`](../../upstream/maps/vendor/cordis/src/utils.toml) `[gaps]`，并以跨包 `pub spec JsCallable`（`invoke`、`clone_cb`）及 `OuterStackFn` 纯 Auto 承接。
- **下一步（`PLAN-025`）**：进入 Cordis 6 文件运行时强连通分量上片（`context.ts` / `reflect.ts` / `events.ts` / `logger.ts`），复用 `PLAN-024` 的 `DisposableList`、18 项 `symbols`、代理追踪与 `JsCallable` 注册调度表。
