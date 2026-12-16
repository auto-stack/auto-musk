# PLAN-026 交付报告 · Cordis 运行时核（下）：Fiber 异步生命周期机与 Registry

> 2026-12-17。[归档 Plan](../plans/archived/026-dsh-cordis-lifecycle.md) · [独立复审](../reviews/026-dsh-cordis-lifecycle.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-c--cordis-核心运行时与服务模型) · [fiber 映射](../../upstream/maps/vendor/cordis/src/fiber.toml) · [registry 映射](../../upstream/maps/vendor/cordis/src/registry.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `vendor/cordis/src/fiber.ts`（blob `6da19b4767c79a9f8a019e701fa852a0b07d4072`，820 行）
  - `vendor/cordis/src/registry.ts`（blob `478cf036cb2339fcd6c092ee0cb6f2babc500014`，337 行）
  - 上游实测：`scripts/cordis-core-lifecycle.spec.ts`（blob `20f456db817bf782cbc5f799dcd8d3cc57b282bf`，188 行，12 项 Vitest 用例）
- **上游依赖与 SCC 闭环**：在 `PLAN-025`（`context`/`reflect`/`events`/`logger`）的基础上闭合 `vendor/cordis/src/` 6 文件核心强连通分量（`context` / `reflect` / `events` / `logger` / `fiber` / `registry`），声明 `scc_peer_sources = ["registry.ts"]`、`scc_deferred_sources = []`。

## 交付范围

- **纯 Auto 异步微任务运行时、`Fiber` 状态机与 `RegistryService`（[`vendor/cordis/src/runtime.at`](../../vendor/cordis/src/runtime.at)、[`fiber.at`](../../vendor/cordis/src/fiber.at)、[`registry.at`](../../vendor/cordis/src/registry.at)）**：
  - 严守纯 Auto 实现与 Cosmokit 桶导入边界：29 条 `use cosmokit...` 语句全部经 `cosmokit.index.*` 点路径导入，零 `use.rs`、零 `extern "C"`、零 junction/symlink；`utils.at` 仅包含 `DisposableList.bucket_of`（`lo = h % 4093; hi = h / 4093`）`i32` 乘法溢出修复以及 `invoke_js_function` / `clone_custom_proxy_handler` / `create_proxy` 的 O(1) MRU 查找优化（未修改对外语义）。
  - **确定性异步原语（`JsPromise` + FIFO `_microtask_q`）**：支持 `promise_with_resolvers` / `promise_resolve` / `promise_reject` / `promise_then` / `promise_finally` / `promise_all` / `enqueue_microtask` / `drain_microtasks`，兼容既有 `JsThenable.is_thenable_val`；将原分散闭包结构体统一收口为共享 `RuntimeCallable` / `SpecCallable` 分派器并消除 O(N) 队列重排开销，在默认 `2^24` WU 与 Windows 1 MB 默认调试栈下稳定执行。
  - **Fiber 生命周期机**：落地 `FiberState`（`PENDING`/`LOADING`/`ACTIVE`/`FAILED`/`UNLOADING`/`DISPOSED`）、`CordisError`（`INACTIVE_EFFECT`）、`ValidationError`（`[Symbol.for('ValidationError')]`）、`resolve_config`（同步标准 Schema 校验、拒绝异步校验、聚合路径报错）、完整 `Fiber`（`effect` / `effectInertia` / 并发屏障 / `setupBarrier` / 同步与异步可迭代 / `getEffects` / `internal/status` / `internal/commit` / `internal/config` / `_checkImpl` / `_refresh` / `_setEpoch` / `_reload` 异常清理与 epoch 覆盖恢复 / `_unload` 依赖滞留等待与孤立 `committed` 回落 / `await` / `restart` / `update` 发布 4 元守卫 / `rawConfig` / `effectiveConfig`），并同步对齐 `Reflect` 与 `Events` 符号事件/委托保护。
  - **Registry 与 Inject**：落地 `RegistryService`（`counter`/`size`/`resolve`/`get`/`has`/`delete`/`keys`/`values`/`entries`/`forEach`/`inject`/`plugin` 返回 `Object.create(fiber)` 带 `.then` 且忽略 `'apply'` 插件名）与 `Inject`（数组/对象/`symbols.checkProto` 原型链合并的 `Inject.resolve` 及类/方法 `@Inject` 装饰器）。
- **验证基础设施与双端对照（[`tools/dsh/verify.py`](../../tools/dsh/verify.py)、[`upstream/dsh.lock`](../../upstream/dsh.lock)、[`upstream/maps/vendor/cordis/src/`](../../upstream/maps/vendor/cordis/src/)）**：
  - 扩展 `verify.py`（`depends_on` 依赖闭包纳入依赖叶 `scc_peer_sources`，注册 `PLAN_SPECS["026"]`）与 `dsh.lock`（注册 `[leaves."026"]`），落地 `fiber.toml`、`registry.toml`、`cordis-lifecycle{,-types}.ts`、`lifecycle.spec.at` 与 `tests/test_dsh_026_cordis_lifecycle.py`。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结上游实测（Vitest）** | 冻结上游 `scripts/cordis-core-lifecycle.spec.ts` | **`compare 026` 内全量跑通 `vitest=12/12`** |
| **双端行为对照（TS RC vs Auto A2R）** | [`tools/dsh/probes/cordis-lifecycle.ts`](../../tools/dsh/probes/cordis-lifecycle.ts) vs [`vendor/cordis/tests/lifecycle.spec.at`](../../vendor/cordis/tests/lifecycle.spec.at) | **`compare 026` `auto_cases=4, traces=8, first_diff=null`**（`type_probe=0`, `engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=1f18bca0472aebf7` / 复审重放 `fbc862add5ec6888`）；覆盖 V-01 `Registry`/`Inject`/`ValidationError`/`effect` 元信息、V-02 更新合并 `[0,1,3]` 与被取代加载异常清理、V-03 依赖滞留 `dispose`/`restart` 双模式 teardown 序与孤立 `committed` 回落、V-04 保留实例更新发布控制、`internal/config` 对象 identity 与 symbol `waterfall` |
| **单端对照（`check-source` / `tsc` / Auto 跨包 / 变异负控 / 外部包）** | [`tools/dsh/probes/cordis-lifecycle-types.ts`](../../tools/dsh/probes/cordis-lifecycle-types.ts)、[`tests/test_dsh_026_cordis_lifecycle.py`](../../tests/test_dsh_026_cordis_lifecycle.py)、`T-06` `$env:TEMP` 外部消费者 | `check-source 026` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=8 peer_checks=1 shared_targets=1 unique_source_count=14 covered_source_count=18`）；`test_dsh_026_cordis_lifecycle.py` **`4/4 OK`**（`check-source` 1 正 + 3 负；`tsc` 1 正 + 1 负；Auto 跨包 1 正 + 1 负；4 项变异负控全触发失败）；`T-06` `$env:TEMP` 独立消费者编译运行通过（`SMOKE_026_OK\|root\|2\|2 value:0`, `engine="a2r"`, `legacy_dispatches=0`） |
| **回归验收（CosmoKit / Utils / Cordis Core / Verify 合同）** | `check-source` & `compare` `010`/`024`/`025`、`test_dsh_011` / `test_dsh_024` / `test_dsh_025` | `010`（`symbols=41`, `auto_cases=4, traces=4`）、`024`（`symbols=12`, `auto_cases=4, traces=8`）、`025`（`symbols=23`, `auto_cases=4, traces=8`）全 PASS；`test_dsh_011` **`4/4 OK`**；`test_dsh_024` + `test_dsh_025` **`8/8 OK`** |

## 提交记录（`plan-026-dev`）

| 提交 | 内容 |
|---|---|
| `4a11f97` | `feat(dsh): PLAN-026 Cordis Fiber lifecycle & Registry (12/12 Vitest, 8 traces)`（14 files, +6744/-1740；T-06 复审绑定基线 `4a11f9726fd74f066a5e8788d7df4a20c0ff6b0e`） |
| 收尾文档提交 | `T-06` 独立复审报告（[`026-dsh-cordis-lifecycle.md`](../reviews/026-dsh-cordis-lifecycle.md)，`blocking_findings: 0`）、本交付报告、`docs/designs/014-native-harness.md` SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/026-dsh-cordis-lifecycle.md`](../plans/archived/026-dsh-cordis-lifecycle.md) |

## 下步交接（`PLAN-027`）

- 进入 R2-C 末片 **`PLAN-027` · Cordis Service 基类、包桶入口与 R2-C 跨包签收**：移植 `vendor/cordis/src/service.ts` 与 `index.ts`，完成 `Service` 构造/`[Symbol.hasInstance]`/原型继承链与 Cordis 全量桶重导出，并在 `dsh.lock` 收口 `025`/`026` 跨叶边界，正式交接 R3（`loader`/`include`）。
