# PLAN-002 交付报告 · HarnessError 错误基类、派生身份与因果链

> 2026-12-13。[归档 Plan](../plans/archived/002-dsh-harness-error.md) · [独立复审](../reviews/002-dsh-harness-error.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md) · [符号映射](../../upstream/maps/packages/util/error/src/index.toml)

## 交付范围

- **纯 Auto 原生错误基类**：`packages/util/error/src/index.at`（`pub spec ErrorLike`、`pub spec HarnessErrorLike: ErrorLike`、`ErrorOptions`、`BaseError`、`HarnessError`、`CAUSE_*` 常量与 `dyn_is_error` / `dyn_is_harness_error`），以 `#[readonly] pub code Str` 实现编译期只读约束，以 `HarnessError.new(message, code, options)` 与 `HarnessError.derived(type_name, message, code, options)` 保持构造参数顺序、空串与大小写、直接实例名与真实派生类型名、以及 8 种 `CAUSE_*` 状态和真实 `Rc` 引用身份链，全程 **零手写 Rust/FFI 代码**，源码中无硬编码派生类列表、无 `message` 解析路由。
- **跨模块重导出与 Auto 原生测试**：
  - `packages/util/error/tests/reexport_consumer.at`：通过 `pub use error.*` 重导出全部公开类型、常量、spec 与辅助函数，提供仅按 `code()` 分派的 `route_by_code`、`inspect_as_generic_error` 及跨重导出直读辅助函数。
  - `packages/util/error/tests/error.spec.at`：直接导入 `error.*` 与 `reexport_consumer.*`，完整覆盖 RC 原生 2 项测试、直接实例名/空串/大小写、`QuotaError` 纯 `code` 路由与不解析消息、省略/空对象/`undefined`/`null`/`0`/共享对象/2 级错误链、以及跨重导出与直接路径对象身份一致性（5 组用例、16 步 `TRACE|{...}` 事件流）。
- **冻结上游锁与映射**：
  - `upstream/dsh.lock`：补充 `[leaves."002"]` 的 `package_json`（`packages/util/error/package.json`，blob `03487c35ca7ea8820a143708ef9b8c2bc15c5ef4`）、`target_test`（`packages/util/error/tests/error.spec.at`）与 `map` 字段；锚定冻结基线 `9c2670d3bce5275e0d1610272958121af87787bb`、`src/index.ts`（`dac2a1b412ef58c201fe107b6a08514f53be4ac7`）及 `tests/error.spec.ts`（`2012fbc596622d6f48856327603f086c51ab1e9c`）。
  - `upstream/maps/packages/util/error/src/index.toml`：9 项符号映射、4 条实现分支、2 项原测对照、12 处上游消费点与 `#[readonly]` / V8 `stack` 差异说明（`rust_ffi = false`, `open_gaps = []`）。
- **双端验证与负控套件**：
  - `tools/dsh/verify.py`：扩展 `PlanSpec` 通用化支持 `001` 与 `002`，新增 `TS_ERROR_REEXPORT_MJS` 与 `TS_ERROR_DRIVER`（覆盖 5 组用例与 16 步轨迹事件）、多模块加载（`extra_auto_modules`）、`forbidden_tokens` 源码审计与按计划动态校验 `vitest` 用例数。
  - `tests/test_dsh_002_error.py`：9 项自动化测试（`V-01` 正例与 3 项来源/篡改/缺符号负控、`V-02/V-03` 全量差分、`V-04` 跨模块/重导出 `#[readonly]` 合法读与 `source.immutable-field` 编译期写拒绝 + 3 项实现负控变体）。
- **设计同步**：更新 `docs/designs/014-native-harness.md` §2.1（`SD-01`）。

## 上游语言与工具链补齐（auto-lang）

按用户约定与设计 014 §4，将本次暴露的通用编译器/代码生成缺口全部补齐于上游 `D:/autostack/auto-lang` 后重编 `auto.exe`：

- `D:/autostack/auto-lang`（合入主干 `adca939265`）：
  - `crates/core/src/source/cst/project.rs`：`type_ref_eq_ignoring_span` 修复 `spec` 签名一致性校验对标识符 `Span` 敏感的误报；
  - `crates/core/src/source/{ast.rs,resolve.rs,cst/project.rs,...}`：通用 `#[readonly]` 字段属性与 `source.immutable-field` 构造后写拒绝；
  - `grammars/auto-source.at` & `crates/core/src/source/packages/binding.rs`：严格限定 `[auto, auto-packages]` 的 `pub spec` / super-spec 与跨模块 `pub use` 重导出及 witness 绑定；
- `D:/autostack/auto-lang`（合入主干 `e046d32044`）：
  - `crates/a2x-rust/src/print.rs`：补齐 `Record`/`Variant` 中 `Ty::Dyn | Ty::Nil | Ty::Object(_)` 字段与负载的 `a2x_coll_dyn_free` / `a2x_dyn_share` 克隆及异常回滚；
  - `crates/a2x-rust/src/lower_coll.rs`：补齐 `FieldGet` 动态字段 `a2x_dyn_share`、活 `A2xDyn` 临时变量按 `View` 传参时在 `ensure_owned_dyn` 物化为独立共享 temp、返回借用动态元素转 owned、以及按 `View` 传递的 `Str` 参数在 `pack_expr_to_dyn` / `owned_or_plain_child` / `copy_for_live_source` 中保持 `&str` 视图语义。
  - 新增端到端回归测试 `crates/auto-lang-ace-host/tests/dsh_002_error_gaps.rs`。
- 编译工具链：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`AUTO_ACE_RUST=ace`，`a2r_dispatches = 1, legacy_dispatches = 0`），`rustc 1.98.0 (88d9e12ae 2026-08-18)`，`node v25.2.1`，`pnpm 11.6.0`。

## 提交记录（`plan-002-dev`）

| 提交 | 内容 |
|---|---|
| `1854397` | 实现纯 Auto `HarnessError`、`reexport_consumer.at`、`error.spec.at`、`dsh.lock`/`index.toml`、`verify.py`（支持 001/002）、`tests/test_dsh_002_error.py`、SD-01 与 Plan 进度（9 files, +1328/-18） |
| 后续文档提交 | `T-05` 独立复审报告（`docs/reviews/002-dsh-harness-error.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/002-dsh-harness-error.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 两项原测与固定来源 | 达成 | `check-source 002` 验证 `9c2670d3`、`397` 份清单（`9` 份 vendor）、9 项符号映射与 12 个消费方；隔离 RC 运行 `vitest=2/2` 全过；`V-01` 3 项来源/篡改/缺符号负控全部具名拦截 |
| AC-02 派生身份、分派与全 cause 状态 | 达成 | 直接 `HarnessError` 与两类不硬编码派生（`SampleError`、`QuotaError`）在空串/大小写、`code` 路由（消息不同同码、消息相同异码）、省略/空/`undefined`/`null`/`0`/共享对象/2 级错误链等 5 组用例 16 步轨迹上与 TS RC 逐行相等（`first_diff=null`） |
| AC-03 跨模块引用、`readonly` 与负控 | 达成 | `V-04` 实测跨重导出合法直读编译退出码 0、写 `e.code = "MUTATED"` 编译期精确报 `source.immutable-field`；硬编码派生名、cause 字符串化、交换构造参数 3 项变体均被检出失败 |
| AC-04 独立复审、第 3 派生探针与线性落地 | 达成 | 独立复审 `T-05`（`reviewed_commit: 1854397`）`outcome: pass`，0 阻塞项；独立构建并运行第 3 派生类型 `RateLimitError as HarnessErrorLike` 经 `route_by_code` 与 `inspect_as_generic_error` 全过；rebase + `wt-guard` + `--ff-only` 落地主干后重跑 002 与 001 全量验证均通过 |

## 实测命令

独立复审（`1854397`）及主干落地（`main`）均完整运行以下检查并全部通过：

1. `python -B tools/dsh/verify.py check-source 002 --repo D:/github/deepseek-harness` -> `check-source PASS plan=002 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9`
2. `python -B tools/dsh/verify.py compare 002 --repo D:/github/deepseek-harness` -> `compare PASS plan=002 vitest=2/2 auto_cases=5 traces=16`（`a2r` 单派发、`legacy_dispatches=0`、`first_diff=null`）
3. `python -B -m unittest -v tests/test_dsh_002_error.py` -> `Ran 9 tests ... OK`
4. `python -B tools/dsh/verify.py compare 001 --repo D:/github/deepseek-harness` -> `compare PASS plan=001 vitest=7/7 auto_cases=8 traces=79`（`PLAN-001` 零回归）
5. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-002/auto-musk` -> `wt-guard: clean`
