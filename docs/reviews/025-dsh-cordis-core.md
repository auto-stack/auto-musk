---
plan: PLAN-025
plan_id: PLAN-025
plan_revision: 1
stage: review
task_id: T-06
commit: b8e3a8e68e955c80adf11581323a0aebfcfe76c9
reviewed_commit: b8e3a8e68e955c80adf11581323a0aebfcfe76c9
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-17
---

# PLAN-025 独立复审报告 · Cordis 运行时核（上）：Context、Reflect、Events 与 Logger

> **复审结论**：**`outcome: pass`**（`commit: b8e3a8e68e955c80adf11581323a0aebfcfe76c9`，`plan_revision: 1`，`blocking_findings: 0`，无阻塞项，含 3 项非阻塞提示）。

- **Plan**：[025-dsh-cordis-core.md](../plans/archived/025-dsh-cordis-core.md)（`plan_id: PLAN-025`，`plan_revision: 1`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～03 核验、独立重放 `check-source 025` / `compare 025` / `test_dsh_025_cordis_core.py` / `compare 024`、纯 Auto 零 FFI 与 `wt-guard` 卫生、桶导入边界核查、SCC 校验扩展审查、RC 源码逐分支审计、`$env:TEMP` 独立外部消费者包实测）
- **Worktree**：`D:/autostack/.wt/musk-025/auto-musk`（分支 `plan-025-dev`）
- **待审提交**：`b8e3a8e68e955c80adf11581323a0aebfcfe76c9`（`feat(cordis): port context, reflect, events, logger core (PLAN-025)`，18 files changed, +6962/-8）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；4 个源模块：`context.ts` blob `b7dcf44ff6003f5443fa6e117ebdc623ae13f8ec`、`reflect.ts` blob `89123616a0cb99c8f97b312d76340f797cbe2d1f`、`events.ts` blob `9e7b6a6633bd661309968cc7743754d16965f62c`、`logger.ts` blob `0dc97c16b35351fa7e811515e7e28ab45144962`）
- **复审约束遵守**：未修改任何源码、探针、规范、映射、测试、锁文件或计划文件；未触碰主检出 `D:/autostack/auto-musk`；所有验证命令均在 `D:/autostack/.wt/musk-025/auto-musk` 下使用 `python -B` 与 `--repo D:/github/deepseek-harness` 执行；`$env:TEMP` 临时目录均已清理；唯一写入文件为本复审报告 `docs/reviews/025-dsh-cordis-core.md`（未提交，供 T-07 统一收尾）。

---

## 1. 提交卫生、纯 Auto 与包边界核查

1. **Git 状态与提交定位**（退出码 0）：
   - `git -C D:/autostack/.wt/musk-025/auto-musk rev-parse HEAD`：`b8e3a8e68e955c80adf11581323a0aebfcfe76c9`
   - `git -C D:/autostack/.wt/musk-025/auto-musk status --short`：空输出（工作区完全干净）。
   - `git -C D:/autostack/.wt/musk-025/auto-musk show --stat b8e3a8e`：18 个文件变更（`docs/plans/025-dsh-cordis-core.md`、`docs/roadmaps/native-harness.md`、`tests/test_dsh_025_cordis_core.py`、`tools/dsh/probes/cordis-core{,-types}.ts`、`tools/dsh/verify.py`、`upstream/dsh.lock`、`upstream/maps/vendor/cordis/src/{context,events,logger,reflect}.toml`、`vendor/cordis/src/{context,events,logger,reflect,runtime,utils}.at`、`vendor/cordis/tests/core.spec.at`）。
2. **禁止项与 worktree 卫生扫描**：
   - `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-025/auto-musk`：`wt-guard: clean — D:\autostack\.wt\musk-025\auto-musk 下无任何 reparse point`（退出码 0）。
   - `Get-ChildItem -Path D:/autostack/.wt/musk-025/auto-musk -Recurse -Force -Attributes ReparsePoint`：无输出（零 junction/symlink）。
   - `git ls-files "*use.rs*"` 与 `rg -n 'extern "C"' vendor/cordis vendor/cosmokit`：均无匹配（退出码 1，纯 Auto 实现、零 `use.rs`、零 FFI）。
3. **跨包依赖与桶导入边界核对**：
   - [`vendor/cordis/pac.at`](../../vendor/cordis/pac.at#L1-L7) 仅声明 `dep "cosmokit" { path: "../cosmokit" }`。
   - `rg -n 'use\s+cosmokit' vendor/cordis/src/` 全量检查显示，`utils.at`（9 条）、`runtime.at`（10 条）、`context.at`（2 条）、`reflect.at`（2 条）、`events.at`（2 条）、`logger.at`（1 条）共 26 条导入全部经 `cosmokit.index.*` 桶路径导入，无一绕过桶直连子模块。
4. **`verify.py` SCC 扩展、`dsh.lock` 与符号映射核查**：
   - [`upstream/dsh.lock`](../../upstream/dsh.lock#L277-L317) 注册 `[leaves."025"]`（`cordis-core`，`depends_on = ["010", "024"]`，`scc_deferred_sources = ["vendor/cordis/src/fiber.ts", "vendor/cordis/src/registry.ts"]`，`scc_shared_targets = ["vendor/cordis/src/runtime.at"]`）及 3 条 `[[leaves."025".scc_peer_sources]]`（`reflect.ts`、`events.ts`、`logger.ts`），各 `source_blob` 与 RC `9c2670d3` 完全一致。
   - [`tools/dsh/verify.py`](../../tools/dsh/verify.py#L634-L668) 注册 `PLAN_SPECS["025"]`，并在 [`verify_symbol_presence`](../../tools/dsh/verify.py#L1766-L1769) 支持门面 `pub use runtime.<sym>` 重导出匹配，在 [`check_source`](../../tools/dsh/verify.py#L1879-L2246) 增加 `scc_peer_sources`、`scc_deferred_sources`、`scc_shared_targets` 与 `covered_sources` / `covered_source_count`（同时保留向后兼容的 `unique_sources` / `unique_source_count`：`unique_source_count = 13`，`covered_source_count = 16`）。
   - 4 个映射文件 [`context.toml`](../../upstream/maps/vendor/cordis/src/context.toml)、[`reflect.toml`](../../upstream/maps/vendor/cordis/src/reflect.toml)、[`events.toml`](../../upstream/maps/vendor/cordis/src/events.toml)、[`logger.toml`](../../upstream/maps/vendor/cordis/src/logger.toml) 共映射 23 个上游符号与 4 个测试用例。

---

## 2. 独立验证命令与实测输出

### 2.1 `check-source` 与 `compare` 独立重放

| 命令 | 退出码 | 实测输出摘要 |
|---|---|---|
| `python -B tools/dsh/verify.py check-source 025 --repo D:/github/deepseek-harness` | `0` | `check-source PASS plan=025 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=23` |
| `python -B tools/dsh/verify.py compare 025 --repo D:/github/deepseek-harness` | `0` | `compare PASS plan=025 vitest=skip(probe) auto_cases=4 traces=8 bin_sha256=e81e3209d3bdb50b` |
| `python -B tools/dsh/verify.py compare 024 --repo D:/github/deepseek-harness` | `0` | `compare PASS plan=024 vitest=skip(probe) auto_cases=4 traces=8 bin_sha256=f1d180e4e0ddce6c` |

`compare 025` 回执（`compare-receipt.json`）逐项核对：
- `exits`：`pnpm_install=0`、`vitest=null`、`type_probe=0`、`ts_driver=0`、`auto_codegen=0`、`rustc=0`、`auto_run=0`、`compare=0`
- `proof`：`{"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`
- `trace_steps_compared`：`8`，`first_diff`：`null`，`ts_cases == auto_cases`（4 案：`case_1_v01_context_brand_extend_isolate_intercept`、`case_2_v02_reflect_provide_accessor_mixin_proxy`、`case_3_v03_events_modes_symbols_filter_and_errors`、`case_4_v04_logger_format_color_levels_errors_and_buffer`）
- `binary_sha256`：`e81e3209d3bdb50b7c9c6009eb477b8e3d7f3972aa944e562f60e9e8f12d38b9`（`024` 回归 `binary_sha256`：`f1d180e4e0ddce6c9124075068f1e356d37bbd72f59e8bace6cd7c335f8595bf`）
- `ts_resolved_imports`：直接从冻结 RC 解析 `context.ts`/`events.ts`/`logger.ts`/`reflect.ts`/`fiber.ts`/`registry.ts`/`utils.ts` 及 `@deepseek-ai/cosmokit`。
- `auto_consumed_files`：独立加载 `cosmokit`（`pac.at` + 7 个 `src/*.at`）、`cordis`（`pac.at` + `context.at`、`events.at`、`logger.at`、`reflect.at`、`runtime.at`、`utils.at`）与 `app`（`vendor/cordis/tests/core.spec.at`）。

### 2.2 `unittest` 验收与变异负控

| 测试命令 | 退出码 | 实测结果 |
|---|---|---|
| `python -B -m unittest -v tests/test_dsh_025_cordis_core.py` | `0` | `Ran 4 tests in 582.359s — OK` |

逐项通过详情：
- `test_v01_check_source_025_scc_and_negative_controls`：`check-source 025` 正例（3 `peer_checks`、1 `shared_targets`、23 `checked_symbols`）+ 3 负例（篡改 peer `reflect.ts` blob、移除 `scc_deferred_sources` 中的 `fiber.ts`、`runtime.at` 注入 `use cosmokit.misc.JsVal` 绕过桶）均按预期失败拦截。
- `test_v02_compare_025_dual_side_parity_and_receipt`：`first_diff=None`、`auto_cases == ts_cases`（4 案 8 步）、`engine="a2r"`、`legacy_dispatches=0`、双方均输出 `ALL_SPEC_PASS|4`。
- `test_v03_ts_and_auto_cross_package_positive_and_negative`：`tsc` 正例 + 负例（`root.isolate(123 as any as symbol)`）、Auto 外部消费者正例（`CONSUMER_025_OK`）+ 负例（`is_bailed(123)` 类型错误）全通过/拦截。
- `test_v04_four_mandatory_mutation_negative_controls`：4 项变异负控（`context_disposables_not_cleared`、`reflect_leading_zero_treated_as_special`、`events_is_bailed_zero_false`、`logger_code_skip_plus13`）全部导致 `compare 025` 失败。

---

## 3. RC 源码逐分支审计

对照冻结 RC `9c2670d3bce5275e0d1610272958121af87787bb` 下 `vendor/cordis/src/{context,reflect,events,logger}.ts` 逐模块核查 [`vendor/cordis/src/runtime.at`](../../vendor/cordis/src/runtime.at)、4 个公开门面及 [`vendor/cordis/src/utils.at`](../../vendor/cordis/src/utils.at) 增量：

1. **`utils.at` 增量（[`utils.at`](../../vendor/cordis/src/utils.at#L752-L1293)）**：
   - 新增 `PROXY_CUSTOM`（`JsProxyHandler`、`NoopProxyHandler`、`create_proxy`），并在 `proxy_has` / `proxy_get` / `proxy_set` / `proxy_apply` 中支持 `PROXY_CUSTOM` trap 分发与沿原型链向底层代理的穿透委托（解决 `Object.create(ctxProxy)` / `ctx.extend()` 继承代理陷阱）。
   - 公开 `context_extend_raw` 并补齐 `symbols.shadow` 自有属性检测与外层阴影包装保留。
2. **`Context`（[`context.at`](../../vendor/cordis/src/context.at#L1-L34)、[`runtime.at`](../../vendor/cordis/src/runtime.at#L3628-L4041)）**：
   - `Context.new()` 完整还原 `context.ts:70-85`：安装 `[Symbol.for('cordis.is')]` 品牌标记与 `extend`/`isolate`/`intercept`/`nodejs.util.inspect.custom`、初始化 `[symbols.isolate]`/`[symbols.intercept]` 空原型表、创建 `ContextProxyHandler` 代理并设置 `ctx.root = self_proxy`、安装 root fiber（`uid=0`）、registry stub、reflect/events/mixins/logger/内置监听器，并在构造末尾调用 `fiber_clear_disposables` 清空默认注册产生的根 `_disposables`。
   - `context_extend_js` 精确保留已有自有 `symbols.shadow` 外层包装；`isolate` / `isolate_fresh` 与 `intercept` 沿原型链派生且不污染父上下文。
3. **`ReflectService`（[`reflect.at`](../../vendor/cordis/src/reflect.at#L1-L12)、[`runtime.at`](../../vendor/cordis/src/runtime.at#L719-L1831)）**：
   - `is_special_property` / `is_canonical_parse_int` 严格区分 symbol、`prototype`/`then`、`_` 前缀与规范整数字符串（`"0"`、`"-5"` 为特殊属性；`"01"`、`"+1"`、`"1.5"` 非规范整数，走服务解析）。
   - `ContextProxyHandler`（`trap_get` / `trap_set` / `trap_has` / `trap_apply`）完整对齐 `reflect.ts:146-222`：特殊属性直透、`target` 自有/原型属性返回 `get_traceable`、accessor 分派、未提供服务在无 `runtime` 根上下文回退非严格读/普通写、有 `runtime` 时走 `internal/get` / `internal/set` waterfall 并通过 `unwrap_access_placeholder_and_throw` + `enhance_access_error` 拼接调用栈。
   - `provide`（重复提供冲突、accessor 类型冲突、活跃时 `notify`、异步释放）、`set`（未提供/跨 fiber 写入校验）、`accessor`、`mixin`（数组与重命名映射、`with_props` 绑定方法 `this`）、`trace`、`bind`（`BindProxyHandler` 对 `this` 与参数追踪）语义完整。
4. **`EventsService`（[`events.at`](../../vendor/cordis/src/events.at#L1-L11)、[`runtime.at`](../../vendor/cordis/src/runtime.at#L1837-L2820)）**：
   - `is_bailed` 仅对 `null`、`undefined`、`false` 返回 `false`，对 `0`、`""`、`NaN`、`true` 返回 `true`。
   - `events_resolve` 与 `events.ts:165-174` 一致：`is_this_arg_candidate` 识别 `object` / `array` / `null` / `function`；符号事件及非 `internal/*` 字符串事件触发 `internal/dispatch`；按 `hook.global` 与 `thisArg[Context.filter]` 过滤。
   - 5 种派发模式（`emit`、`bail`、`waterfall` 含 `next() called multiple times` 重入抛错、`serial` 含 `JsThenable` 解包与拒绝透传、`parallel` 含多错误汇入 `AggregateError`）、`on`/`once` 注销返回值（首次 `true`、二次 `undefined`）及构造期内置 `internal/listener` / `internal/update` / `internal/config` 均已对齐。
5. **`Logger` & `LoggerService`（[`logger.at`](../../vendor/cordis/src/logger.at#L1-L30)、[`runtime.at`](../../vendor/cordis/src/runtime.at#L154-L248,L2826-L3610)）**：
   - `LoggerLevel`（`ERROR=0`、`WARN=1`、`INFO=2`、`DEBUG=3`）、`c16`（6 项）、`c256`（75 项）、`logger_code`（UTF-16 码元 32-bit 有符号哈希 `((hash << 3) - hash) + code + 13`）、`logger_color` 与 `logger_format`（`%s/%d/%i/%f/%o/%O/%c/%C/%%`、自定义 formatter、未知占位符保留、多余参数拼接、`maxLength=10240` 逐行截断、`Error` 首参栈展开）与 RC 一致。
   - `logger_dispatch_record` 完整覆盖 `Error.cause` 递归双记录与 `AggregateError` 子错展开跳过外层；`LoggerService` 维持 `bufferSize=1000` 环形缓冲、`exporter` 生命周期注册、以及 `resolve_logger_intercept` 沿 `Context.intercept` 原型链祖先优先合流。

---

## 4. `$env:TEMP` 独立外部消费者包实测

在 `$env:TEMP` 下创建独立临时目录 `rev025-ext-*`（测试结束后 `finally` 块自动清理删除），复制当前 worktree 的 `vendor/cosmokit` 与 `vendor/cordis`，由外部消费者包 `rev025ext`（`pac.at` 声明 `dep "cosmokit"` 与 `dep "cordis"`，`api: "rust"`）导入 `cordis.{context,reflect,events,logger}` 并以 `D:/autostack/auto-man/target/debug/auto.exe rust src/main.at`（`AUTO_ACE_RUST=ace` + `AUTO_ACE_RUST_PROOF`）及 `rustc --edition 2021 -A warnings` 编译运行：

- **编译与 A2R 证明**：`AUTO_EXIT=0`、`RUSTC_EXIT=0`、`RUN_EXIT=0`；`PROOF={"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`。
- **实测输出**：`RUN_OUT=SMOKE_025_OK|2|93|1 value:0`（验证 `Context.new()`、`context_is`、`fiber_disposable_count()==0`、`ReflectService.provide` + `ctx.get_prop`、`is_special_property("0")`/`!"01"`、`is_bailed(0)`/`!is_bailed(false)`、`LoggerService.call_named("smoke").info(...)`、`LoggerLevel.INFO()==2`、`Logger.code("smoke", 2)==93`、`buffer_len()==1`）。

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **`LoggerService` JS 对象属性 `buffer` / `bufferSize` 与共享中心 `rrec` 未联动**：[`create_logger_service_js`](../../vendor/cordis/src/runtime.at#L3525-L3527) 在 JS 对象 `self_fn` 上创建了独立的空数组 `buffer` 与 `bufferSize = 1000`，而 [`DefaultBufferExporterFn`](../../vendor/cordis/src/runtime.at#L3484-L3491) 与 [`LoggerService.buffer_len` / `buffer_get` / `set_buffer_size`](../../vendor/cordis/src/runtime.at#L4167-L4195) 读写的是 `_roots[root_id].buf_msgs` 与 `buf_size`。若后续上层直接读取 JS 侧 `ctx.get_prop("logger").get_str("buffer")`，将看到独立空数组而非 `buf_msgs`；可在 `PLAN-026/027` 顺手将 `self_fn.buffer` 指向 `JsVal { raw: rrec.buf_msgs }`。
2. **`logger_code` 中 `INT32_MIN` 极端边界转换**：[`logger_code`](../../vendor/cordis/src/runtime.at#L2874-L2878) 先执行 `var idx_base int = abs_hash.to(int)` 再对调色板长度取模；若输入字符串的 32-bit 有符号哈希恰好命中 `-2147483648`（概率 $1/2^{32}$），`2147483648i64.to(int)` 在 32-bit `int` 下会回绕为负值。常规输入不受影响，后续可改为先做 `i64` 取模再 `.to(int)`。
3. **Fiber/Registry 延迟项与包桶入口顺延规划**：按 [PLAN-025](../plans/025-dsh-cordis-core.md) 与 `scc_deferred_sources` 约定，完整 `Fiber` 异步状态机与 `RegistryService` 将在 `PLAN-026` 交付并闭合 6 文件 SCC，完整 `vendor/cordis/src/index.at` 桶入口将在 `PLAN-027` 与 `Service` 同步落地；当前 `runtime.at` 仅包含根 Fiber 支撑与 `create_registry_stub_js()` 最小桩。
