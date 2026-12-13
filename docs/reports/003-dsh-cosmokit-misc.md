# PLAN-003 交付报告 · CosmoKit 基础类型、对象操作与隐藏属性

> 2026-12-13。[归档 Plan](../plans/archived/003-dsh-cosmokit-misc.md) · [独立复审](../reviews/003-dsh-cosmokit-misc.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md) · [符号映射](../../upstream/maps/vendor/cosmokit/src/misc.toml)

## 交付范围

- **纯 Auto 原生模块**：[`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at)（1100 行），全程 **零手写 Rust/FFI 代码**（无 `use.rs` / `extern "C"`），完整实现：
  - `JsSymbol`（`unique` 与 `for_key` 全局注册表）、`JsKey`（字符串/Symbol 区分）、`JsVal` 动态 JS 值与 `Rc` 共享对象（ES `OrdinaryOwnPropertyKeys` 枚举序 + 非可枚举/可写/可配置属性描述符槽表 + `freeze`/`shallow_clone`）；
  - 7 项 TypeScript 类型工具向 Auto 编译期构型的静态映射：`Dict<T>`（泛型的类型/键值查询表）、`Never`、`ExtractResult<U>`、`MaybeArray<T>`、`Promisify<T>`、`Awaitable<T>`、`IntersectLeft + IntersectRight -> IntersectBoth` / `IntersectPair` 与 `accept_intersect`（类型表达差异与保留边界诚实记录于 `misc.toml` `[gaps]`，未用宽松 `any` 遮蔽）；
  - 9 项公开运行时函数 + 别名 + 类型化属性定义入口：`noop`、`is_nullable`、`is_non_nullable`、`is_plain_object`（falsy 原值透传，包括区分 `false` 与 `0`）、`filter_keys`、`map_values`、`value_map`、`pick`（含 `forced`、无键浅拷贝、重复键容忍）、`omit`、`define_property` / `define_property_str` / `define_property_sym`、`make_array_from_nullable`。
- **跨模块消费与原生差分规格**：
  - `vendor/cosmokit/tests/misc_consumer.at`（39 行）：验证 `pub use misc.*` 跨模块重导出与 `pub use misc.map_values as value_map_alias` 真实别名绑定、`array_from_consumer`、`attach_hidden_pair`。
  - `vendor/cosmokit/tests/misc.spec.at`（469 行）：5 组用例（25 步 `TRACE|{...}` 事件流），覆盖 `noop`/`is_nullable`/`is_non_nullable`/`is_plain_object`/`make_array`、`filter_keys` 枚举顺序（`"2"`、`"10"`、`"b"`、`"a"`）与回调抛错中止、`map_values` 与 `value_map_alias` 回调及异常中止、`pick`/`omit` 浅拷贝引用身份与 `forced`/`undefined`、以及 `define_property` 隐藏/不可变重定义/Symbol 属性。
- **TS 对照探针、许可与上游锁/映射**：
  - `upstream/licenses/cosmokit-LICENSE`（1071 字节，SHA-256 `034fb52b...`）：与 `9c2670d3:vendor/cosmokit/LICENSE`（blob `9fdec8c979b135b9433ad31949828f42a8eaa8a6`）逐字节一致。
  - `tools/dsh/probes/cosmokit-misc-types.ts`（61 行，`tsc --noEmit --strict` 正反类型校验）与 `tools/dsh/probes/cosmokit-misc.ts`（359 行，TS 实测运行探针直接导入未改动 RC `vendor/cosmokit/src/misc.ts` 与 `array.ts`）。
  - `upstream/dsh.lock`：更新 `[leaves."003"]`（含 `package_json` blob `68a8153db08b194a688a51684f512eeeb4ff0928`、`license_path` / `license_blob`、`probe`、`target_test`、`map`）。
  - `upstream/maps/vendor/cosmokit/src/misc.toml`：17 项符号映射、4 条实现分支、5 项探针用例对照、29 处上游 `@deepseek-ai/cosmokit` 消费文件列表及 `[gaps]` 记录。
- **验证器与自动化测试**：
  - `tools/dsh/verify.py`：扩展 `PlanSpec`（`probe_rel`、`type_probe_rel`、`upstream_license_rel`、`pnpm_filters`）、支持可选 `vitest`、包级许可核验与 `tsc` TS 类型探针，注册 `"003"` 方案并保持 `"001"` / `"002"` 原样无回归。
  - `tests/test_dsh_003_cosmokit_misc.py`：8 项自动化测试（`V-01` 来源/错提交/篡改源/篡改许可/删符号、`7` 类 Auto 类型正例与 `5` 项编译期负拒、`compare 003` 正例及 `4` 项源码突变负控）。
- **设计同步**：更新 `docs/designs/014-native-harness.md` §2.1（`SD-01`）。

## 上游语言与工具链补齐（auto-lang）

按用户约定与设计 014 §4，将本次暴露的编译器与代码生成缺口全部补齐于上游 `D:/autostack/auto-lang` 后重编 `auto.exe`：

- `D:/autostack/auto-lang`（合入主干 `6798e0b19b`）：
  - `crates/a2x-rust/src/lower_coll.rs`：`CreateClosure` 的 `CaptureMode::Move` 对 `Ty::Dyn | Ty::Object(_) | Ty::Nil` 在闭包外提升 `a2x_dyn_share` 共享句柄 `__cap_dyn_*` 并向 `ClosureLit` 传入共享克隆以支持 `FnMut` 可重入修改；同时 `CallClosure` 对 `hir::ExprKind::ReadLocal` owned 实参执行 `copy_for_live_source` 避免循环/中止退出路径二次释放。
  - `crates/auto-lang-ace-host/tests/dsh_003_misc_gaps.rs`：新增 `dsh_003_closure_object_capture_fnmut_reentrancy_and_abort`。
- `D:/autostack/auto-lang`（合入主干 `0cb8d64222`）：
  - `crates/core/src/source/resolve.rs`：`infer_closure_expr` 对 `ExprKind::Method | MethodCall` 补齐用户定义 `record` / `variant` 的静态方法、实例方法与变体构造臂返回类型推断，消除跨模块闭包返回 `JsVal.of_str(...)` 时的 `VT::I32` 退化与 `source.type-mismatch` 误报。
  - `crates/auto-lang-ace-host/tests/dsh_003_misc_gaps.rs`：新增 `dsh_003_closure_returns_record_static_and_instance_method`。
- 编译工具链：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`AUTO_ACE_RUST=ace`，`a2r_dispatches = 1, legacy_dispatches = 0`），`rustc 1.98.0 (88d9e12ae 2026-08-18)`，`node v25.2.1`，`pnpm 11.6.0`。

## 提交记录（`plan-003-dev`）

| 提交 | 内容 |
|---|---|
| `7f88706` | 实现纯 Auto `misc.at`、`misc_consumer.at`、`misc.spec.at`、`dsh.lock` / `cosmokit-LICENSE` / `misc.toml`、TS 运行与类型探针、`verify.py`（支持 001–003）、`tests/test_dsh_003_cosmokit_misc.py`、`SD-01` 与 Plan 进度（12 files, +2750/-45） |
| 后续文档提交 | `T-05` 独立复审报告（`docs/reviews/003-dsh-cosmokit-misc.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/003-dsh-cosmokit-misc.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 固定来源、许可与符号/消费清点 | 达成 | `check-source 003` 验证 `9c2670d3`、`397` 份清单（`9` 份 vendor）、`cosmokit-LICENSE`（blob `9fdec8c9...`）、`17` 项符号映射与 `29` 个消费方；`V-01` 4 项来源/篡改/许可/缺符号负控全部拦截 |
| AC-02 类型映射边界诚实化与正反样例 | 达成 | `cosmokit-misc-types.ts` 经隔离 RC 安装下的 `tsc --noEmit --strict` 通过；Auto 端 7 类类型构型正例编译运行通过，5 项类型不匹配/缺字段/缺 spec 合规负例编译期明确拒收；未覆盖约束如实登记于 `misc.toml` `[gaps]` |
| AC-03 纯 Auto 实现、零手写 FFI 与跨模块验证 | 达成 | `misc.at`（1100 行）不含 `use.rs` 或 `extern "C"`；`compare 003` 全量 5 组用例 25 步与 RC 逐行相等（`first_diff=null`），`generated.rs` 确认 `value_map_alias` 与 `attach_hidden_pair` 实调跨模块函数；4 项突变负控全检出 |
| AC-04 独立复审、补充探针与线性落地 | 达成 | 独立复审 `T-05`（`reviewed_commit: 7f8870670d2602716f7fb4605f589a48795b2ad9`）`outcome: pass`，0 阻塞项；独立探针验证 `"0"`/`"02"`/`"100"`/`"3"` 枚举序、`pick`/`omit` 重复键、隐藏 symbol 与 `false`/`0` 差异返回；rebase + `wt-guard` + `--ff-only` 落地主干后重跑 `003`、`002`、`001` 全量通过 |

## 实测命令

独立复审（`7f88706`）及主干落地（`main`）均完整运行以下检查并全部通过：

1. `python -B tools/dsh/verify.py check-source 003 --repo D:/github/deepseek-harness` -> `check-source PASS plan=003 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=17`
2. `python -B tools/dsh/verify.py compare 003 --repo D:/github/deepseek-harness` -> `compare PASS plan=003 vitest=skip(probe) auto_cases=5 traces=25`（`exits.type_probe=0`、`a2r` 单派发、`legacy_dispatches=0`、`first_diff=null`）
3. `python -B -m unittest -v tests/test_dsh_003_cosmokit_misc.py` -> `Ran 8 tests ... OK`
4. `python -B tools/dsh/verify.py compare 002 --repo D:/github/deepseek-harness` -> `compare PASS plan=002 vitest=2/2 auto_cases=5 traces=16`（`PLAN-002` 零回归）
5. `python -B tools/dsh/verify.py compare 001 --repo D:/github/deepseek-harness` -> `compare PASS plan=001 vitest=7/7 auto_cases=8 traces=79`（`PLAN-001` 零回归）
6. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-003/auto-musk` -> `wt-guard: clean`
