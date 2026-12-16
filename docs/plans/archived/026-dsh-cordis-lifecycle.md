---
plan_id: PLAN-026
status: archived
feature_name: Cordis 运行时核（下）：Fiber 异步生命周期机与 Registry
author: [Antigravity]
created_at: 2026-12-17
updated_at: 2026-12-17
plan_revision: 3
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-026 · Cordis 运行时核（下）：Fiber 异步生命周期机与 Registry

## 0. 变更摘要

R2-C 第三片，前置为 `PLAN-025`（`vendor/cordis/src/context.ts` / `reflect.ts` / `events.ts` / `logger.ts` -> `runtime.at` + 4 个门面）已复审并合入 `main`（`333ab8c`）。本计划以纯 Auto 原生完成 `vendor/cordis/src/fiber.ts`（820 行）与 `vendor/cordis/src/registry.ts`（337 行）的完整生命周期与注册中心移植，落地确定性 FIFO 微任务队列与 `JsPromise`、`FiberState`/`CordisError`/`ValidationError`/`resolve_config`、`Fiber` 异步装载/卸载/更新/依赖滞留等待状态机、`RegistryService`/`Inject`/`Plugin`，以及闭合 6 文件 Cordis 核强连通分量（`{context, reflect, events, logger, fiber, registry}`），在 `compare 026` 中串联冻结上游 `scripts/cordis-core-lifecycle.spec.ts` 全 12 项 Vitest 实测与双端 4 案 8 步轨迹核验。

## 1. 目标

- 全部新增 Auto 代码留在 `vendor/cordis/src/`（扩展 `runtime.at`，新增 `fiber.at` 与 `registry.at` 门面；`utils.at` 仅包含 `DisposableList.bucket_of` 的 `i32` 乘法溢出修复以及 `invoke_js_function` / `clone_custom_proxy_handler` 的 O(1) MRU 查找优化），保持零 `use.rs`、零 `extern "C"`，且全部 Cosmokit 导入严格经 `cosmokit.index.*` 桶路径。
- 逐符号等价实现：
  - `fiber.ts`：`FiberState`（`PENDING`/`LOADING`/`ACTIVE`/`FAILED`/`DISPOSED`/`UNLOADING`）、`CordisError`（`INACTIVE_EFFECT`）、`ValidationError`（`[Symbol.for('ValidationError')]`）、`resolveConfig`（同步标准 Schema 验证、拒绝异步校验、`ValidationError` 聚合路径报错）、`Fiber`（完整 `effect` 含 `effectInertia`/同步与异步可迭代/`setupBarrier`/`wrapper.then`/`getEffects`、`parent.fiber.effect` 与 `emitPluginDisposed`、`internal/status`、`internal/commit`、`internal/config`、`_checkImpl`/`_refresh`/`_setEpoch`/`_reload`/`_unload`/`await`/`restart`/`update`/`rawConfig`/`effectiveConfig`/`name`），并同步对齐 `ReflectWaterfallInnerGet`、`ProvideDisposeFn` 与 `reflect_notify_impl` 的依赖退场与孤立穿透规则。
  - `registry.ts`：`RegistryService`（`counter`/`size`/`resolve`/`get`/`has`/`delete`/`keys`/`values`/`entries`/`forEach`/`inject`/`plugin` 返回 `Object.create(fiber)` 带 `.then` 且忽略 `'apply'` 名称）、`Inject`（类/方法装饰器与 `Inject.resolve` 含 `symbols.checkProto` 原型继承）。
- 扩展 `tools/dsh/verify.py`（在 `depends_on` 解析纳入依赖叶的 `scc_peer_sources`，并注册 `PLAN_SPECS["026"]`）与 `upstream/dsh.lock`（注册 `[leaves."026"]` 含 `scc_peer_sources` [`registry.ts`] 与空 `scc_deferred_sources`）。
- 通过 `scripts/cordis-core-lifecycle.spec.ts` 全 12 项 Vitest、双端 4 案 8 步等价核验、TS/Auto 跨包正反例、4 项变异负控及 `010`/`011`/`024`/`025` 全套回归。

## 2. 架构方案

1. **纯 Auto 确定性异步原语（`JsPromise` + FIFO 微任务队列）**：在 `vendor/cordis/src/runtime.at` 落地 `JsPromise` 与 FIFO `_microtask_q`（支持 `promise_with_resolvers`/`promise_resolve`/`promise_reject`/`promise_then`/`promise_finally`/`promise_all`/`enqueue_microtask`/`drain_microtasks`），并保持与既有 `JsThenable.is_thenable_val` 兼容。
2. **闭合 6 文件 SCC 共享核 + 忠实门面**：扩展 `runtime.at` 完成完整 `Fiber` 异步状态机、`RegistryService`、`Inject`、`BuiltinInternalConfigFn` 与 `Reflect` 依赖追踪闭环，并以 `vendor/cordis/src/fiber.at` 与 `registry.at` 通过 `pub use` 暴露公开 API（零循环 `use`）。
3. **验证闭环**：扩展 `verify.py`、`dsh.lock`、`fiber.toml`/`registry.toml`、双端探针 `cordis-lifecycle{,-types}.ts`、`vendor/cordis/tests/lifecycle.spec.at` 与 `tests/test_dsh_026_cordis_lifecycle.py`。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe`）、Python 3.11+（`python -B`）与固定 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树仅用标准 `git worktree`，零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [执行路线](../../roadmaps/native-harness.md) · [PLAN-025 交付报告](../../reports/025-dsh-cordis-core.md) · 冻结源码：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`：
- `vendor/cordis/src/fiber.ts`（820 行，blob `6da19b4767c79a9f8a019e701fa852a0b07d4072`）
- `vendor/cordis/src/registry.ts`（337 行，blob `478cf036cb2339fcd6c092ee0cb6f2babc500014`）
- `scripts/cordis-core-lifecycle.spec.ts`（188 行，12 项 Vitest 用例，blob `20f456db817bf782cbc5f799dcd8d3cc57b282bf`）

## 5. 详细设计

### 文件与接口

- 更新：`vendor/cordis/src/runtime.at`、`tools/dsh/verify.py`、`upstream/dsh.lock`（新增 `[leaves."026"]`）、`docs/roadmaps/native-harness.md`。
- 新增：`vendor/cordis/src/fiber.at`、`vendor/cordis/src/registry.at`、`vendor/cordis/tests/lifecycle.spec.at`、`upstream/maps/vendor/cordis/src/fiber.toml`、`upstream/maps/vendor/cordis/src/registry.toml`、`tools/dsh/probes/cordis-lifecycle.ts`、`tools/dsh/probes/cordis-lifecycle-types.ts`、`tests/test_dsh_026_cordis_lifecycle.py`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-026` 的 `fiber.ts`/`registry.ts` 映射、6 文件 SCC 闭合与 `scripts/cordis-core-lifecycle.spec.ts` 12/12 Vitest + 双端轨迹对照结果，并更新 `docs/roadmaps/native-harness.md` `PLAN-026` 状态为已完成。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 026 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 026 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_026_cordis_lifecycle.py
```

- V-01 `Registry` & `Inject`：`resolve`（函数/对象/`{ apply }`/`get`/`has`/`delete`）、`'apply'` 匿名规则、`Inject.resolve`（数组/对象/`symbols.checkProto` 原型继承）、类与方法 `@Inject` 装饰器、`Registry.inject`、`ValidationError` 与 `resolveConfig`。
- V-02 `Fiber.effect` & 重载合并：`effectInertia`/并发屏障/`setupBarrier` 失败回滚/`TypeError('Invalid effect')`、同步/异步生成器 effect、`getEffects()`、加载期多次 `update()` 合并（如 `[0, 1, 3]` / `[0, 1]`）与被取代激活异常清理。
- V-03 依赖滞留、孤立穿透与服务撤回：`retains isolated providers through dependent teardown`（`dispose` 与 `restart` 双模式：先撤消费方再撤提供方）、`separates own isolated provisions from the committed injection`（内层 `provide` 撤回后回落 `committed` 外层值及未注入孤立隔离抛 `"without inject"`）。
- V-04 保留实例更新发布控制、`internal/config`  identity 与 Symbol 事件：`publishes successful retained-instance updates and ignores stale or rejected completions`（并发陈旧与拒绝更新不影响已发布 `effectiveConfig`）、`does not publish an old update after raw retention / restart / dispose`、`keeps the restarted config identity when a listener delegates`、`supports symbol events and rejects repeated waterfall delegation`；以及 TS `tsc` / Auto 跨包正反例、4 项变异负控。
- V-05 回归：`010`、`024`、`025`、`026` 的 `check-source` 与 `compare`，以及 `tests/test_dsh_011_verify_contract.py`、`tests/test_dsh_024_cordis_utils.py`、`tests/test_dsh_025_cordis_core.py`。

## 7. 验收标准

- AC-01 `vendor/cordis/src/{runtime,fiber,registry,utils}.at` 零 `use.rs`、零 `extern "C"`，全部 Cosmokit 导入经 `cosmokit.index.*`（`check-source 026` 通过且 `utils.at` 仅包含 `DisposableList.bucket_of` 溢出修复与 O(1) MRU 查找优化）。
- AC-02 `compare 026` 中冻结上游 `scripts/cordis-core-lifecycle.spec.ts` `12/12` Vitest 通过且双端 4 案 8 步轨迹完全一致（`first_diff=None`, `engine="a2r"`, `legacy_dispatches=0`, `ALL_SPEC_PASS|4`）。
- AC-03 `test_dsh_026_cordis_lifecycle.py` 4 项单测与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、归档与 `--ff-only` 合入清理及主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-026` worktree、编写 `docs/plans/026-dsh-cordis-lifecycle.md` 并更新路线状态
- [x] **T-02**: 在 `vendor/cordis/src/runtime.at` 实现 `JsPromise`/微任务队列、`Fiber` 状态机、`RegistryService`/`Inject` 及 `Reflect`/`Events` 闭环
- [x] **T-03**: 创建 `vendor/cordis/src/fiber.at` 与 `vendor/cordis/src/registry.at` 门面导出
- [x] **T-04**: 扩展 `tools/dsh/verify.py`、更新 `upstream/dsh.lock`、创建 TOML 映射 / 双端探针 / `lifecycle.spec.at` / `test_dsh_026_cordis_lifecycle.py`
- [x] **T-05**: 运行全套验证、Vitest 12/12 与 V-05 回归并提交 `plan-026-dev` 基线
- [x] **T-06**: 执行独立复审并产出 `docs/reviews/026-dsh-cordis-lifecycle.md`（`blocking_findings: 0`）
- [x] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验，并切回规划阶段进入 `PLAN-027`

## 9. 验证实测记录（T-05）

- `python -B tools/dsh/verify.py check-source 026 --repo D:/github/deepseek-harness`: PASS (`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=8`)
- `python -B tools/dsh/verify.py compare 026 --repo D:/github/deepseek-harness`: PASS (`vitest=12/12 auto_cases=4 traces=8 bin_sha256=1f18bca0472aebf7`)
- `python -B -m unittest -v tests/test_dsh_026_cordis_lifecycle.py`: `Ran 4 tests in 441.430s OK`（含 4 项变异负控）
- V-05 回归：`check-source` (`010`/`024`/`025`/`026`) 全 PASS；`compare` (`010` 4 traces / `024` 8 traces / `025` 8 traces) 全 PASS；`test_dsh_011_verify_contract.py`（4/4 OK）；`test_dsh_024_cordis_utils.py` + `test_dsh_025_cordis_core.py`（8/8 OK）
- 纯净性：`vendor/cordis/src/utils.at` 仅含 `DisposableList.bucket_of` `i32` 溢出修复与 O(1) MRU 查找优化；`vendor/cordis/src/*.at` 零 `use.rs` / 零 `extern "C"`，全部 Cosmokit 导入经 `cosmokit.index.*`；工作树零 symlink/junction。
