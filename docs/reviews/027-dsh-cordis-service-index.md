---
plan: PLAN-027
plan_id: PLAN-027
plan_revision: 1
stage: review
task_id: T-06
commit: bb82cc154e2c04f9fed799da9d7f031abbe756a5
reviewed_commit: bb82cc154e2c04f9fed799da9d7f031abbe756a5
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-17
---

# PLAN-027 独立复审报告 · Cordis Service 基类、包桶入口与 R2-C 跨包签收

> **复审结论**：**`outcome: pass`**（`commit: bb82cc154e2c04f9fed799da9d7f031abbe756a5`，`plan_revision: 1`，`blocking_findings: 0`，无阻塞项，含 2 项非阻塞提示）。

- **Plan**：[027-dsh-cordis-service-index.md](../plans/archived/027-dsh-cordis-service-index.md)（`plan_id: PLAN-027`，`plan_revision: 1`）
- **复审任务**：T-06（AC-01～03 核验、独立重放 `check-source 027` / `compare 027` / `test_dsh_027_cordis_service_index.py` / `check-source 010` / `compare 010` / `compare 026`、纯 Auto 零 FFI 与 `wt-guard` 卫生、桶导入与纯 `pub use` 边界核查、`verify_barrel_reexports` 泛化与 `runtime.at` 增量审查、RC 源码逐分支审计、`$env:TEMP` 独立外部消费者包实测）
- **Worktree**：`D:/autostack/.wt/musk-027/auto-musk`（分支 `plan-027-dev`）
- **待审提交**：`bb82cc154e2c04f9fed799da9d7f031abbe756a5`（相对 `d48f9ee` 共 13 files changed, +2820/-11）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；2 个源模块：`vendor/cordis/src/service.ts` blob `dc5742f8c22d338e6aee874b5bca51b3e3031165`、`vendor/cordis/src/index.ts` blob `5c27008b44d50b8319ab3828ba02bd94adc5aa16`；注：`D:/github/deepseek-harness` 工作区当前 `HEAD` 为 `da0d9842537f4ce472691d53ad9467eaa5a0b0a8`，`verify.py` 与本复审按固定 commit `9c2670d3bce5275e0d1610272958121af87787bb` 校验 git blob）
- **复审约束遵守**：未修改任何源码、探针、映射、测试、锁文件或计划文件；未触碰主检出 `D:/autostack/auto-musk`；所有验证命令均在 `D:/autostack/.wt/musk-027/auto-musk` 下使用 `python -B` 与 `--repo D:/github/deepseek-harness` 执行；`$env:TEMP` 外部消费者临时目录已自动清理；唯一写入文件为本复审报告 `docs/reviews/027-dsh-cordis-service-index.md`（未提交，供 T-07 统一收尾）。

---

## 1. 提交卫生、纯 Auto 与包边界核查

1. **Git 状态与提交定位**（退出码 0）：
   - `git rev-parse HEAD`：`bb82cc154e2c04f9fed799da9d7f031abbe756a5`（分支 `plan-027-dev`，`git status --short` 为空）。
   - `git diff d48f9ee..bb82cc1 --stat`：13 个文件变更（`docs/plans/027-dsh-cordis-service-index.md`、`docs/roadmaps/native-harness.md`、`tests/test_dsh_027_cordis_service_index.py`、`tools/dsh/probes/cordis-service-index{,-types}.ts`、`tools/dsh/verify.py`、`upstream/dsh.lock`、`upstream/maps/vendor/cordis/src/{index,service}.toml`、`vendor/cordis/src/{index,runtime,service}.at`、`vendor/cordis/tests/service_index.spec.at`）。
2. **禁止项与 worktree 卫生扫描**：
   - `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-027/auto-musk`：`wt-guard: clean — D:\autostack\.wt\musk-027\auto-musk 下无任何 reparse point`（退出码 0）。
   - `git ls-files "*use.rs*"` 与 `rg -n 'extern "C"' vendor/cordis vendor/cosmokit`：均无匹配（纯 Auto 实现、零 `use.rs`、零 FFI）。
   - `rg -n 'A2X_RT_BUDGET' tools/ tests/ vendor/`：无匹配（未通过预算覆写绕过运行时检查）。
   - `rg -n '^\s*pub\s+(fn|type|const|spec|enum|struct|mod)\b' vendor/cordis/src/index.at`：无匹配（[`index.at`](../../vendor/cordis/src/index.at#L1-L123) 仅包含 `pub use` 重导出，零局部 `pub` 声明）。
3. **跨包依赖与桶导入边界核对**：
   - [`vendor/cordis/pac.at`](../../vendor/cordis/pac.at#L1-L7) 仅声明 `dep "cosmokit" { path: "../cosmokit" }`。
   - `rg -n 'use\s+cosmokit' vendor/cordis/src/` 全量扫描：`events.at`（2 条）、`context.at`（2 条）、`logger.at`（1 条）、`registry.at`（1 条）、`utils.at`（9 条）、`fiber.at`（2 条）、`reflect.at`（2 条）、`service.at`（7 条，[`service.at`](../../vendor/cordis/src/service.at#L5-L11)）、`runtime.at`（10 条），共 36 条导入全部经 `cosmokit.index.*` 桶路径导入，无一绕过桶直连子模块。
4. **`runtime.at` 增量审计（`git diff d48f9ee..bb82cc1 -- vendor/cordis/src/runtime.at`）**：
   - 仅 4 行新增（[`runtime.at`](../../vendor/cordis/src/runtime.at#L1690-L1696)）：在 `fiber_execute_runner` 的 `if is_constructor(cb)` 分支读取 `cb.prototype`，当 `is_object(cb_proto)` 时以 `JsVal.of_object_with_proto(cb_proto)` 构造 `inst`，使类插件实例完整继承原型链（如 `[Service.invoke]` / `[Service.check]` / `[Service.init]`）。
5. **`verify.py`、`dsh.lock` 与符号映射核查**：
   - [`upstream/dsh.lock`](../../upstream/dsh.lock#L347-L369) 注册 `[leaves."027"]`（`cordis-service-index`，`source = "vendor/cordis/src/index.ts"` blob `5c27008b44d50b8319ab3828ba02bd94adc5aa16`，`depends_on = ["010", "024", "025", "026"]`）及 `[[leaves."027".scc_peer_sources]]`（`vendor/cordis/src/service.ts` blob `dc5742f8c22d338e6aee874b5bca51b3e3031165`）。
   - [`tools/dsh/verify.py`](../../tools/dsh/verify.py#L704-L740) 注册 `PLAN_SPECS["027"]`；[`verify_barrel_reexports`](../../tools/dsh/verify.py#L1669-L1817) 泛化 `pkg_src_dir`、新增 `_find_child_entry`（[`verify.py`](../../tools/dsh/verify.py#L1708-L1717)，支持 `scc_peer_sources`）与 `_child_defines_or_reexports`（[`verify.py`](../../tools/dsh/verify.py#L1744-L1753)，兼容 `pub use` 门面模块）。
   - [`service.toml`](../../upstream/maps/vendor/cordis/src/service.toml#L1-L89)（9 个公开符号映射与 `[gaps]` 说明）与 [`index.toml`](../../upstream/maps/vendor/cordis/src/index.toml#L1-L441)（`barrel = true`，`expected_runtime_export_count = 28`，28 个运行时重导出 + 24 个伴随类型/辅助重导出 + 4 个测试映射）全量通过 `check-source 027`。

---

## 2. 独立验证命令与实测输出

### 2.1 `check-source` 与 `compare` 独立重放

| 命令 | 退出码 | 实测输出摘要 |
|---|---|---|
| `python -B tools/dsh/verify.py check-source 027 --repo D:/github/deepseek-harness` | `0` | `check-source PASS plan=027 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=37` |
| `python -B tools/dsh/verify.py compare 027 --repo D:/github/deepseek-harness` | `0` | `compare PASS plan=027 vitest=skip(probe) auto_cases=4 traces=8 bin_sha256=5c2cc7014432c806` |
| `python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness` | `0` | `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41` |
| `python -B tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness` | `0` | `compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=554f84b97e1b50f3` |
| `python -B tools/dsh/verify.py compare 026 --repo D:/github/deepseek-harness` | `0` | `compare PASS plan=026 vitest=12/12 auto_cases=4 traces=8 bin_sha256=f8be95118b37286c` |

`compare 027` 回执（`compare-receipt.json`）逐项核对：
- `exits`：`pnpm_install=0`、`vitest=null`、`type_probe=0`、`ts_driver=0`、`auto_codegen=0`、`rustc=0`、`auto_run=0`、`compare=0`
- `proof`：`{"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`
- `trace_steps_compared`：`8`，`first_diff`：`null`，`ts_cases == auto_cases`（4 案：`case_1_v01_service_provide_check_tracker_and_lifecycle`、`case_2_v02_service_callable_extend_and_filter`、`case_3_v03_service_resolve_config_and_has_instance`、`case_4_v04_package_barrel_and_cross_package_flow`），双端输出均含 `ALL_SPEC_PASS|4`
- `binary_sha256`：`5c2cc7014432c806c5f39885b6bd28984c855f2b1e54ab00156c070f04a17535`（`010` 回归：`554f84b97e1b50f3966d09fe0f4754c3100c859498b5ee7721508b4efa120899`；`026` 回归：`f8be95118b37286c2c63084a7dce80867fe08e13872cd98eaf6f362aa2394750`、`vitest_total_count=12` / `vitest_pending_count=0`）
- `source-check.json`（`027`）：`checked_symbols` 共 37 项（28 项桶重导出 + 9 项 `service.ts` 符号）、`peer_checks=1`（`vendor/cordis/src/service.ts` -> `vendor/cordis/src/service.at`）、`shared_targets=[]`、`unique_source_count=15`、`covered_source_count=20`

### 2.2 `unittest` 验收与变异负控

| 测试命令 | 退出码 | 实测结果 |
|---|---|---|
| `python -B -m unittest -v tests/test_dsh_027_cordis_service_index.py` | `0` | `Ran 4 tests in 472.614s — OK` |

逐项通过详情：
- `test_v01_check_source_027_barrel_and_negative_controls`：`check-source 027` 正例（`peer_checks == 1`，`checked_symbols >= 28`）+ 3 负控（将 `pub use service.Service` 篡改为 `pub use context.Context as Service`、删除 `pub use service.Service`、将 `service.at` 中 `use cosmokit.index.JsVal` 替换为 `use cosmokit.misc.JsVal`）全部抛出 `VerifyError`。
- `test_v02_compare_027_dual_side_parity_and_receipt`：`type_probe == 0`、`compare == 0`、`first_diff=None`、`auto_cases == ts_cases`（4 案 8 步）、`engine="a2r"`、`legacy_dispatches=0`，双端输出均含 `ALL_SPEC_PASS|4`。
- `test_v03_ts_and_auto_cross_package_positive_and_negative`：TS `tsc` 正例（[`cordis-service-index-types.ts`](../../tools/dsh/probes/cordis-service-index-types.ts)）通过 + 负例（从 `index.ts` 导入未导出的 `ReflectService`）失败；Auto 外部消费者正例（`CONSUMER_027_OK|demo`、`engine="a2r"`、`legacy_dispatches=0`）通过 + 负例（`Service.new(123, 456)` 类型错）编译失败。
- `test_v04_four_mandatory_mutation_negative_controls`：4 项变异负控（`service_skip_static_provide_fallback`、`service_skip_callable_branch`、`service_reverse_resolve_config_precedence`、`service_break_has_instance_proxy_unwrap`）全部导致 `compare 027` 非零失败。

---

## 3. RC 源码逐分支审计

对照冻结 RC `9c2670d3bce5275e0d1610272958121af87787bb` 下 `vendor/cordis/src/{service,index}.ts` 核查 [`vendor/cordis/src/service.at`](../../vendor/cordis/src/service.at)、[`vendor/cordis/src/index.at`](../../vendor/cordis/src/index.at) 与 [`vendor/cordis/src/runtime.at`](../../vendor/cordis/src/runtime.at)：

1. **`Service` 静态符号与构造语义（[`service.at`](../../vendor/cordis/src/service.at#L183-L251)）**：
   - `Service.{init, check, config, invoke, extend, tracker, resolve_config}` 与 `ctor_js()` 上的 `init` / `check` / `config` / `invoke` / `extend` / `tracker` / `resolveConfig` 属性均精确对应 `symbols.{init, check, config, invoke, extend, tracker, resolveConfig}`（对照 `service.ts:13-25`）。
   - `Service.construct` 对可空 `name_val` 回退读取 `this.constructor.provide`（`L222-L225`）；构造 `Tracker { associate: name, property: "ctx" }`；检测到 `[symbols.invoke]` 时执行 `join_prototype(js_get_prototype_of(this_obj), JsVal.function_proto())` 与 `create_callable`（`L233-L237`）；写入 `ctx`、`define_property_str("name", ...)` 与 `define_property(..., symbols.tracker, tracker_js)`（`L238-L240`）；调用 `ctx.reflect.provide(name, self_obj, check_fn)`（`L242-L249`）。
2. **原型方法与 `Symbol.hasInstance`（[`service.at`](../../vendor/cordis/src/service.at#L253-L362)）**：
   - `filter_context`（`[symbols.filter]`，`L253-L261`）：比较 `ctx[symbols.isolate][this.name]` 与 `this.ctx[symbols.isolate][this.name]` 的 `same_ref`。
   - `extend_instance`（`[symbols.extend]`，`L263-L276`）：可调用服务经 `create_callable(name, self_js, tr)` 派生，普通服务经 `JsVal.of_object_with_proto(self_js)` 派生，随后以 `svc_assign_props` 拷贝可枚举自有键（含字符串与符号键，[`svc_assign_props`](../../vendor/cordis/src/service.at#L61-L98)）。
   - `resolve_config_for`（`[symbols.resolveConfig]`，`L278-L326`）：沿 `this.ctx[Context.intercept]` 原型链检查 `proxy_has` 与 `find_own_entry_slot >= 0` 前插祖先条目（更近根者优先），前置 `base`、后置 `head`，若存在 `this.Config.merge` 则调用之，否则退化为浅合并新对象。
   - `has_instance`（`Service[Symbol.hasInstance]`，`L328-L350`）：对 falsy 实例返回 `false`，沿 `ctor.prototype?.constructor` 匹配 `ctor_js` 并经 `js_get_prototype_of(ctor)` 逐层解包代理构造链（循环保护上限 128）。
   - `define_subclass`（`L352-L362`）与 `runtime.at` `fiber_execute_runner`（[`runtime.at`](../../vendor/cordis/src/runtime.at#L1690-L1696)）：支撑 `ctx.plugin(SubService, cfg)` 的原型链与实例方法/符号方法完整继承。
3. **包桶 `index.at`（[`index.at`](../../vendor/cordis/src/index.at#L1-L123)）**：
   - 仅含 `pub use` 重导出（123 行，零局部定义），按 `context`（7）、`events`（4）、`fiber`（20）、`logger`（16）、`registry`（4）、`service`（2）、`utils`（52）全量导出 28 项上游运行时符号及全部 Auto 伴随类型/辅助绑定，且与 `vendor/cordis/src/index.ts` 一致**不导出** `reflect` 模块。

---

## 4. `$env:TEMP` 独立外部消费者包实测

在 `$env:TEMP` 下创建独立临时目录 `rev027-ext-*`（`finally` 块自动清理删除），`pac.at` 直接声明 `dep "cosmokit"` 指向 `D:/autostack/.wt/musk-027/auto-musk/vendor/cosmokit` 与 `dep "cordis"` 指向 `D:/autostack/.wt/musk-027/auto-musk/vendor/cordis`（`api: "rust"`），源码**仅**从 `cordis.index.*` 导入 `Context`、`Service`、`FiberState`、`LoggerLevel`、`RegistryService`、`Inject` 与 `drain_microtasks`，使用 `$env:AUTO_ACE_RUST="ace"` + `D:/autostack/auto-man/target/debug/auto.exe rust src/main.at` 与 `rustc --edition 2021 -A warnings rust/src/main.rs` 编译运行：

- **编译与 A2R 证明**：`AUTO_EXIT=0`、`RUSTC_EXIT=0`、`RUN_EXIT=0`；`PROOF={"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`；`CLEANED=True`。
- **实测输出**：`RUN_OUT=REV027_CONSUMER_OK|demo|1 value:0`（验证通过 `cordis.index.*` 完成 `Context.new`、`Service.new`、`Service.has_instance`、`FiberState.ACTIVE`、`LoggerLevel.INFO`、`RegistryService.from_ctx`、`Inject.create` 与 `drain_microtasks` 跨包消费闭环）。

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **`index.at` 未跨包转导出 `cosmokit` 的 `Volatile` / `VolatileSnapshot`**：上游 [`index.ts`](../../upstream/maps/vendor/cordis/src/index.toml#L1-L16) 末尾含 `export type { Volatile, VolatileSnapshot } from '@deepseek-ai/cosmokit'`（TS 纯类型重导出）。受限于 `verify_barrel_reexports` 按同包 `pkg_src_dir` 校验子模块来源，Auto 端 [`index.at`](../../vendor/cordis/src/index.at) 仅重导出 Cordis 自有 7 个子模块，Auto 消费者如需 `Volatile`/`VolatileSnapshot` 可直接从 `cosmokit.index.*` 导入，而 TS 类型探针 [`cordis-service-index-types.ts`](../../tools/dsh/probes/cordis-service-index-types.ts#L22-L23) 已实测校验上游 TS 导出契约。
2. **上游 `D:/github/deepseek-harness` 工作树处于较新提交**：该仓工作区当前 `HEAD` 为 `da0d9842537f4ce472691d53ad9467eaa5a0b0a8`（其中 `service.ts` 后续已演进为 `mergeIntercept`/`resolveIntercept`）；`verify.py` 与本复审均通过 git commit 精确锁定至 `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`），不受后续上游提交影响。
