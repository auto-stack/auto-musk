---
plan: PLAN-026
plan_id: PLAN-026
plan_revision: 3
stage: review
task_id: T-06
commit: 4a11f9726fd74f066a5e8788d7df4a20c0ff6b0e
reviewed_commit: 4a11f9726fd74f066a5e8788d7df4a20c0ff6b0e
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-17
---

# PLAN-026 独立复审报告 · Cordis 运行时核（下）：Fiber 异步生命周期机与 Registry

> **复审结论**：**`outcome: pass`**（`commit: 4a11f9726fd74f066a5e8788d7df4a20c0ff6b0e`，`plan_revision: 3`，`blocking_findings: 0`，无阻塞项，含 2 项非阻塞提示）。

- **Plan**：[026-dsh-cordis-lifecycle.md](../plans/archived/026-dsh-cordis-lifecycle.md)（`plan_id: PLAN-026`，`plan_revision: 3`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～03 核验、独立重放 `check-source 026` / `compare 026` / `test_dsh_026_cordis_lifecycle.py` / `compare 024` / `compare 025`、纯 Auto 零 FFI 与 `wt-guard` 卫生、桶导入边界核查、SCC 闭合与 `utils.at` 增量审查、RC 源码逐分支审计、`$env:TEMP` 独立外部消费者包实测）
- **Worktree**：`D:/autostack/.wt/musk-026/auto-musk`（分支 `plan-026-dev`）
- **待审提交**：`4a11f9726fd74f066a5e8788d7df4a20c0ff6b0e`（`feat(dsh): PLAN-026 Cordis Fiber lifecycle & Registry (12/12 Vitest, 8 traces)`，相对 `333ab8c` 共 14 files changed, +6744/-1740）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；2 个源模块：`vendor/cordis/src/fiber.ts` blob `6da19b4767c79a9f8a019e701fa852a0b07d4072`、`vendor/cordis/src/registry.ts` blob `478cf036cb2339fcd6c092ee0cb6f2babc500014`；上游测试：`scripts/cordis-core-lifecycle.spec.ts` blob `20f456db817bf782cbc5f799dcd8d3cc57b282bf`）
- **复审约束遵守**：未修改任何源码、探针、规范、映射、测试、锁文件或计划文件；未触碰主检出 `D:/autostack/auto-musk`；所有验证命令均在 `D:/autostack/.wt/musk-026/auto-musk` 下使用 `python -B` 与 `--repo D:/github/deepseek-harness` 执行；`$env:TEMP` 外部消费者临时目录已自动清理；唯一写入文件为本复审报告 `docs/reviews/026-dsh-cordis-lifecycle.md`（未提交，供 T-07 统一收尾）。

---

## 1. 提交卫生、纯 Auto 与包边界核查

1. **Git 状态与提交定位**（退出码 0）：
   - `git rev-parse HEAD`：`4a11f9726fd74f066a5e8788d7df4a20c0ff6b0e`（基线 `4a11f97`，分支 `plan-026-dev`）。
   - `git diff 333ab8c..4a11f97 --stat`：14 个文件变更（`docs/plans/026-dsh-cordis-lifecycle.md`、`docs/roadmaps/native-harness.md`、`tests/test_dsh_026_cordis_lifecycle.py`、`tools/dsh/probes/cordis-lifecycle{,-types}.ts`、`tools/dsh/verify.py`、`upstream/dsh.lock`、`upstream/maps/vendor/cordis/src/{fiber,registry}.toml`、`vendor/cordis/src/{fiber,registry,runtime,utils}.at`、`vendor/cordis/tests/lifecycle.spec.at`）。
2. **禁止项与 worktree 卫生扫描**：
   - `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-026/auto-musk`：`wt-guard: clean — D:\autostack\.wt\musk-026\auto-musk 下无任何 reparse point`（退出码 0）。
   - `Get-ChildItem -Path D:/autostack/.wt/musk-026/auto-musk -Recurse -Force -Attributes ReparsePoint`：空输出（零 junction/symlink）。
   - `git ls-files "*use.rs*"` 与 `rg -n 'extern "C"' vendor/cordis vendor/cosmokit`：均无匹配（纯 Auto 实现、零 `use.rs`、零 FFI）。
   - `rg -n 'A2X_RT_BUDGET' tools/ tests/ vendor/`：无匹配（未通过预算覆写绕过运行时检查）。
3. **跨包依赖与桶导入边界核对**：
   - [`vendor/cordis/pac.at`](../../vendor/cordis/pac.at#L1-L7) 仅声明 `dep "cosmokit" { path: "../cosmokit" }`。
   - `rg -n 'use\s+cosmokit' vendor/cordis/src/` 全量扫描：`context.at`（2 条）、`events.at`（2 条）、`utils.at`（9 条）、`reflect.at`（2 条）、`registry.at`（1 条）、`logger.at`（1 条）、`fiber.at`（2 条）、`runtime.at`（10 条），共 29 条导入全部经 `cosmokit.index.*` 桶路径导入，无一绕过桶直连子模块。
4. **`utils.at` 增量审计（`git diff 333ab8c..4a11f97 -- vendor/cordis/src/utils.at`）**：
   - 仅包含三处与计划目标完全一致的窄改进：
     1. [`invoke_js_function`](../../vendor/cordis/src/utils.at#L89-L96)：将全表遍历复制改为 O(1) 原地 `remove(hi)` + 末尾 `push` MRU 调度；
     2. [`DisposableList.bucket_of`](../../vendor/cordis/src/utils.at#L236-L238)：将 `(h * 265443) % cap` 拆分为 `(lo * 265443 + hi) % cap`（`lo = h % 4093`, `hi = h / 4093`）防止 `i32` 乘法溢出；
     3. [`find_custom_proxy_idx` / `clone_custom_proxy_handler` / `create_proxy`](../../vendor/cordis/src/utils.at#L775-L808)：引入 `_custom_proxy_hids` 逆向 MRU 查找与原地移尾复用，消除重复全表重建。
5. **`verify.py`、`dsh.lock` 与符号映射核查**：
   - [`upstream/dsh.lock`](../../upstream/dsh.lock#L319-L345) 注册 `[leaves."026"]`（`cordis-lifecycle`，`depends_on = ["010", "024", "025"]`，`scc_deferred_sources = []` 闭合 6 文件 SCC，`scc_shared_targets = ["vendor/cordis/src/runtime.at"]`）及 `[[leaves."026".scc_peer_sources]]`（`vendor/cordis/src/registry.ts`），`source_blob` / `test_blob` 与 RC `9c2670d3` 完全一致。
   - [`tools/dsh/verify.py`](../../tools/dsh/verify.py#L669-L703) 注册 `PLAN_SPECS["026"]`，并在 [`check_source`](../../tools/dsh/verify.py#L1954-L1960) 扩展 `depends_on` 解析以纳入上游依赖叶的 `scc_peer_sources`。
   - [`fiber.toml`](../../upstream/maps/vendor/cordis/src/fiber.toml#L1-L107)（6 符号、8 条测试映射）与 [`registry.toml`](../../upstream/maps/vendor/cordis/src/registry.toml#L1-L32)（2 符号）共覆盖 8 个上游公开符号并全量通过 `check-source 026`。

---

## 2. 独立验证命令与实测输出

### 2.1 `check-source` 与 `compare` 独立重放

| 命令 | 退出码 | 实测输出摘要 |
|---|---|---|
| `python -B tools/dsh/verify.py check-source 026 --repo D:/github/deepseek-harness` | `0` | `check-source PASS plan=026 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=8` |
| `python -B tools/dsh/verify.py compare 026 --repo D:/github/deepseek-harness` | `0` | `compare PASS plan=026 vitest=12/12 auto_cases=4 traces=8 bin_sha256=fbc862add5ec6888` |
| `python -B tools/dsh/verify.py compare 024 --repo D:/github/deepseek-harness` | `0` | `compare PASS plan=024 vitest=skip(probe) auto_cases=4 traces=8 bin_sha256=8e1bd9e66b3e3074` |
| `python -B tools/dsh/verify.py compare 025 --repo D:/github/deepseek-harness` | `0` | `compare PASS plan=025 vitest=skip(probe) auto_cases=4 traces=8 bin_sha256=b754f3e1f579b24f` |

`compare 026` 回执（`compare-receipt.json`）逐项核对：
- `exits`：`pnpm_install=0`、`vitest=0`、`type_probe=0`、`ts_driver=0`、`auto_codegen=0`、`rustc=0`、`auto_run=0`、`compare=0`
- `vitest_total_count`：`12`，`vitest_pending_count`：`0`，`vitest_cases` 全部 12 项 `"passed"`
- `proof`：`{"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`
- `trace_steps_compared`：`8`，`first_diff`：`null`，`ts_cases == auto_cases`（4 案：`case_1_v01_registry_inject_validation_and_effects`、`case_2_v02_coalesced_updates_and_superseded_failure`、`case_3_v03_isolated_provider_teardown_and_own_provisions`、`case_4_v04_retained_updates_race_guards_and_config_identity`）
- `binary_sha256`：`fbc862add5ec68887b37a9ebadde73d3ae51d5e9bea8327f13707e6e37c3ee36`（`024` 回归：`8e1bd9e66b3e30748720514ec45d84943528b116a05fd00174f5d5cc23cb2e05`；`025` 回归：`b754f3e1f579b24f3b315a410cdf7b479d03248ff083d0777da18dabc40db7d0`）
- `source-check.json`：`peer_checks=1`（`vendor/cordis/src/registry.ts` -> `vendor/cordis/src/registry.at`）、`shared_targets=1`（`vendor/cordis/src/runtime.at`）、`checked_symbols=8`、`unique_source_count=14`、`covered_source_count=18`

### 2.2 `unittest` 验收与变异负控

| 测试命令 | 退出码 | 实测结果 |
|---|---|---|
| `python -B -m unittest -v tests/test_dsh_026_cordis_lifecycle.py` | `0` | `Ran 4 tests in 475.227s — OK` |

逐项通过详情：
- `test_v01_check_source_026_scc_and_negative_controls`：`check-source 026` 正例（`covered_source_count == 18`，1 `peer_checks`，1 `shared_targets`）+ 3 负例（篡改 `registry.ts` blob、从 `depends_on` 移除 `"025"`、`runtime.at` 注入 `use cosmokit.misc.JsVal` 绕过桶）全部按预期拦截。
- `test_v02_compare_026_vitest_and_dual_side_parity`：`vitest == 0`（`12/12`）、`type_probe == 0`、`first_diff=None`、`auto_cases == ts_cases`（4 案 8 步）、`engine="a2r"`、`legacy_dispatches=0`，双端输出均含 `ALL_SPEC_PASS|4`。
- `test_v03_ts_and_auto_cross_package_positive_and_negative`：`tsc` 正例 + 负例（`fib.state === 'broken'` 赋给 `number`）+ Auto 外部消费者正例（`CONSUMER_026_OK|root`）+ 负例（`resolve_config(123, 456)` 类型错）全通过/拦截。
- `test_v04_four_mandatory_mutation_negative_controls`：4 项变异负控（`fiber_skip_dependent_wait_on_unload`、`fiber_publish_stale_update_config`、`reflect_committed_shadowed_by_isolate`、`registry_keep_apply_as_plugin_name`）全部导致 `compare 026` 非零失败。

---

## 3. RC 源码逐分支审计

对照冻结 RC `9c2670d3bce5275e0d1610272958121af87787bb` 下 `vendor/cordis/src/{fiber,registry}.ts` 逐模块核查 [`vendor/cordis/src/runtime.at`](../../vendor/cordis/src/runtime.at)、[`vendor/cordis/src/fiber.at`](../../vendor/cordis/src/fiber.at) 与 [`vendor/cordis/src/registry.at`](../../vendor/cordis/src/registry.at)：

1. **纯 Auto `JsPromise` 与 FIFO 微任务队列（[`runtime.at`](../../vendor/cordis/src/runtime.at#L471-L1052)）**：
   - 实现 `enqueue_microtask`、`drain_microtasks`（FIFO 游标推进并在队列耗尽后重置）、`promise_with_resolvers`、`promise_resolve`（含自引用环检测、原生 Promise 链接及 legacy/custom thenable 解包）、`promise_reject`、`promise_then`、`promise_finally`、`promise_all`、`promise_state`/`promise_value`/`promise_reason`。无任何占位桩或宿主 FFI 绕过。
2. **`ValidationError`、`resolveConfig`、`CordisError` 与 `FiberState`（[`runtime.at`](../../vendor/cordis/src/runtime.at#L1243-L1363)）**：
   - `FiberState` 枚举值与 `fiber.ts:177-184` 一致；`CordisError` 覆盖 `INACTIVE_EFFECT`（`"cannot create effect on inactive context"`）；`ValidationError` 通过 `Symbol.for('ValidationError')` 品牌化并按 `.` 拼接路径；`resolve_config` 同步调用 `~standard.validate` 并拒绝返回 `then` 对象（抛 `TypeError('Async config validation is not supported')`）。
3. **完整 `Fiber` 异步状态机（[`runtime.at`](../../vendor/cordis/src/runtime.at#L1386-L2699,L2725-L3077)）**：
   - `fiber_effect_run` 实现 `effectInertia`、同步数组/可迭代与异步可迭代、`setupBarrier`（setup 进行中触发释放时先等待 setup 完成/失败回滚）、`wrapper.then`、以及 `getEffects()` 标签树；非函数/非空/不可迭代返回值抛 `TypeError('Invalid effect')`。
   - `create_child_fiber_js` / `op_child_teardown` 完整对齐 `fiber.ts:268-347`：`parent.fiber.effect('ctx.plugin()')` 托管释放、先发 `internal/plugin` 再检查依赖（父卸载重入不激活子纤维）、销毁时 `emitPluginDisposed`、从 `runtime.fibers` 摘除并在计数归零时调用 `registry.delete`。
   - `fiber_reload` / `fiber_unload` / `fiber_refresh` / `fiber_set_epoch` / `fiber_update_impl` / `fiber_restart_impl` / `fiber_await_impl` 严格实现依赖追踪与等待滞留（`fiber_has_waiting_dependents` 先等全部 `dependents` 卸载释放再运行自身 disposer）、加载期更新合并、被取代激活失败不污染新 epoch，以及 `op_update_publish` 四重守卫（`!restarted && uid !== null && configRevision === cr && epoch === ep && committed === comm`）。
4. **`Reflect` / `Events` 协同闭环（[`runtime.at`](../../vendor/cordis/src/runtime.at#L3259-L3323,L3523-L3776,L4601-L4849)）**：
   - `op_reflect_inner_get` 在同一 `cur_fiber` 内先取 `committed[prop]`，再由匹配的自身 `provisions`（`keys_match` 校验隔离键）覆盖，沿满足隔离键的 `parent` 链上溯，未注入即越过隔离边界抛 `"without inject"`，匹配 `inject` 但未提供抛 `"inactive context"`。
   - `install_builtin_event_listeners` 挂载 `internal/listener`（把非全局 `internal/update` 挂入 `fiber.update_hooks`）、`internal/update`（prepend+global 链式调度）与 `internal/config`（`!fiber.runtime` 透传，否则走 `resolve_config`）；`Context.new` 构造末尾调用 `fiber_clear_disposables` 清除内置监听/mixin 注册产生的根 `_disposables`。
5. **`Inject`、`RegistryService` 与门面导出（[`runtime.at`](../../vendor/cordis/src/runtime.at#L5711-L6225,L6688-L6884)、[`fiber.at`](../../vendor/cordis/src/fiber.at#L1-L29)、[`registry.at`](../../vendor/cordis/src/registry.at#L1-L12)）**：
   - `inject_resolve` 支持数组、对象及 `symbols.checkProto` 原型链递归合并；`inject_decorator` 支持 `kind === 'class'`（挂载原型继承的 `inject` 与 `checkProto`）和 `kind === 'method'`（挂载 `symbols.decorator` 与 `addInitializer` + `initHooks`）。
   - `RegistryService` 完整实现 `counter`/`size`/`resolve`/`get`/`has`/`delete`/`keys`/`values`/`entries`/`forEach`/`inject`/`plugin`；`registry_plugin_impl` 忽略 `'apply'` 名称并返回以 `fiber` 为原型的 `.then` 包装代理；`fiber.at` 与 `registry.at` 仅含 `pub use runtime.*`，零循环 `use`。

---

## 4. `$env:TEMP` 独立外部消费者包实测

在 `$env:TEMP` 下创建独立临时目录 `rev026-ext-*`（`finally` 块自动清理删除），`pac.at` 直接声明 `dep "cosmokit"` 指向 `D:/autostack/.wt/musk-026/auto-musk/vendor/cosmokit` 与 `dep "cordis"` 指向 `D:/autostack/.wt/musk-026/auto-musk/vendor/cordis`（`api: "rust"`），导入 `cordis.context.Context`、`cordis.fiber.{Fiber, FiberState, CordisError, ValidationError, resolve_config, drain_microtasks}` 与 `cordis.registry.{RegistryService, Inject}`，使用 `$env:AUTO_ACE_RUST="ace"` + `D:/autostack/auto-man/target/debug/auto.exe rust src/main.at` 与 `rustc --edition 2021 -A warnings rust/src/main.rs` 编译运行：

- **编译与 A2R 证明**：`AUTO_EXIT=0`、`RUSTC_EXIT=0`、`RUN_EXIT=0`；`PROOF={"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`；`CLEANED=True`。
- **实测输出**：`RUN_OUT=SMOKE_026_OK|root|2|2 value:0`（验证 `Fiber.from_ctx`、`FiberState.ACTIVE()`、`CordisError.make("INACTIVE_EFFECT", "")`、`Inject.resolve`、`ValidationError.make` + `is_validation_error`、`resolve_config`、`RegistryService.counter()` 与 `drain_microtasks()`）。

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **`fiber_execute_runner` 未对同步/异步异常二次调用 `splice_composed_error`**：[`splice_composed_error`](../../vendor/cordis/src/runtime.at#L1636-L1660) 已就位且 [`fiber_execute_runner`](../../vendor/cordis/src/runtime.at#L1665-L1676,L1772) 已收集 `outer_lines`，但异常抛出时仅保留原始 `Error` 栈而未额外拼接外层调用栈。当前 12/12 Vitest 与双端 8 步轨迹全部精确一致，后续如需对照 `composeError` 栈文本细节可再增强拼接。
2. **包桶入口 `vendor/cordis/src/index.at` 仍按路线顺延至 `PLAN-027`**：当前 `vendor/cordis/src/` 已完整覆盖 `utils`、`context`、`reflect`、`events`、`logger`、`fiber`、`registry` 7 个模块及 `runtime.at` 共享核；剩余 `service.ts` 与包总入口 `index.ts`（含 `Service` 基类与 `[Symbol.hasInstance]`）按[执行路线](../roadmaps/native-harness.md#L89)归入 `PLAN-027`。
