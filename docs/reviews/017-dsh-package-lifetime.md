---
plan: PLAN-017
plan_id: PLAN-017
plan_revision: 2
stage: review
task_id: T-06
commit: af1a15f80e8c9f1160dd49e7ee0a481c85720a9d
reviewed_commit: af1a15f80e8c9f1160dd49e7ee0a481c85720a9d
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-14
---

# PLAN-017 独立复审报告 · 包导出、活根所有权与长进程验收

> **复审结论**：**`outcome: pass`**（`commit: af1a15f80e8c9f1160dd49e7ee0a481c85720a9d`，`plan_revision: 2`，`blocking_findings: 0`，无阻塞项，含 2 项非阻塞提示）。

- **Plan**：[017-dsh-package-lifetime.md](../plans/017-dsh-package-lifetime.md)（`plan_id: PLAN-017`，`plan_revision: 2`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～04 独立核验、`vendor/cosmokit/pac.at` 原仓包布局、40 项运行时桶导出与 `Never`/`ExtractResult`/`MaybeArray`/`Promisify` 类型导出、`_js_slot_gen` 代际防悬垂句柄、`js_root_scope_enter`/`pin`/`exit` + `js_heap_safepoint` 正常生命周期与双独立消费者交错释放/同槽复用独立 A2R 实测）
- **Worktree**：`D:/autostack/.wt/musk-017/auto-musk`（分支 `plan-017-dev`）
- **提交范围**：`af1a15f80e8c9f1160dd49e7ee0a481c85720a9d`（`feat(dsh-017): add pac.at, slot generation guards, root-scope lifecycle, full type exports, and long-process verification`，13 files changed, +1098/-59）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；`vendor/cosmokit/src/index.ts` blob `b6b7144168ae62cf1242fe051baa4ba35babcaa7`）
- **复审约束遵守**：未修改任何源码、探针、规范、映射、测试、计划或设计文件；所有命令均针对 `D:/autostack/.wt/musk-017/auto-musk` 与 `--repo D:/github/deepseek-harness` 并使用 `python -B` 执行（未在仓库根运行 `auto.exe rust`）；`$env:TEMP` 独立 A2R 实测及临时输出目录均在检查后清理；唯一写入文件为本复审报告 `docs/reviews/017-dsh-package-lifetime.md`。

---

## 1. 提交卫生与范围核查

1. **`git -C D:/autostack/.wt/musk-017/auto-musk show --stat af1a15f80e8c9f1160dd49e7ee0a481c85720a9d`**（退出码 0）：
   - 改动限于 13 个目标文件：`docs/designs/014-native-harness.md`、`docs/plans/017-dsh-package-lifetime.md`、`tests/test_dsh_010_cosmokit_index.py`、`tests/test_dsh_016_graph_fidelity.py`、`tests/test_dsh_017_package_lifetime.py`、`tools/dsh/probes/cosmokit-index-types.ts`、`tools/dsh/probes/cosmokit-index.ts`、`upstream/maps/vendor/cosmokit/src/index.toml`、`vendor/cosmokit/pac.at`、`vendor/cosmokit/src/index.at`、`vendor/cosmokit/src/misc.at`、`vendor/cosmokit/tests/index.spec.at`、`vendor/cosmokit/tests/misc.spec.at`。
   - `git -C D:/autostack/.wt/musk-017/auto-musk status --short` 复审前输出为空（工作树干净），`HEAD` 确认为 `af1a15f80e8c9f1160dd49e7ee0a481c85720a9d`。
2. **禁止项与隔离边界扫描**：
   - `wt-guard.ps1`：`wt-guard: clean — D:\autostack\.wt\musk-017\auto-musk 下无任何 reparse point`。
   - `use.rs`：`git -C D:/autostack/.wt/musk-017/auto-musk ls-files "*use.rs*"` 返回零匹配。
   - `extern "C"`：`git -C D:/autostack/.wt/musk-017/auto-musk grep -n 'extern "C"' -- vendor/ tools/ tests/` 返回零匹配（纯 Auto 实现，零 FFI）。
   - `TRACE|` 硬编码常量移除：`git grep -n "flat_live\|slots_reused" -- tools/dsh/probes/cosmokit-index.ts vendor/cosmokit/tests/index.spec.at` 在 `cosmokit-index.ts` 返回零匹配；`index.spec.at` 仅在 `LIFECYCLE_METRICS|` 中由真实轮次计数动态计算 `flat_live` 与 `slots_reused`，`TRACE|` 行仅输出真实 `retained_ok_after_rounds`、`retained_ok_after_leak_cleanup`、`cross_consumer_shared_ok`、`positive_leak_detected`。
   - `js_heap_collect` 正常生命周期边界：`git grep -n "js_heap_collect" -- vendor/ tools/ tests/` 确认 `index.spec.at` 与消费者路径均未调用测试专用 `js_heap_collect`，仅 `index.at` 保留 `pub use misc.js_heap_collect` 桶导出，且 `misc.at` 中 `js_root_scope_exit`（第 444 行）与 `js_heap_safepoint`（第 451 行）在 `_js_auto_gc_enabled` 为真时调用内部 `js_heap_collect_internal(List<JsVal>.new())`。

---

## 2. 独立验证命令与实测输出

| 检查项 | 命令 | 退出码 | 实测输出摘要 |
|---|---|---|---|
| `check-source 010` | `python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-017/auto-musk` | 0 | `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41` |
| `compare 010` | `python -B tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-017/auto-musk` | 0 | `compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=42a74524e22acafe`；`exits={pnpm_install:0, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `check-source 003` | `python -B tools/dsh/verify.py check-source 003 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-017/auto-musk` | 0 | `check-source PASS plan=003 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=17` |
| `compare 003` | `python -B tools/dsh/verify.py compare 003 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-017/auto-musk` | 0 | `compare PASS plan=003 vitest=skip(probe) auto_cases=5 traces=25 bin_sha256=6dbdfdeebfb74447`；`exits.compare=0`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `check-source 009` | `python -B tools/dsh/verify.py check-source 009 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-017/auto-musk` | 0 | `check-source PASS plan=009 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=2` |
| `compare 009` | `python -B tools/dsh/verify.py compare 009 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-017/auto-musk` | 0 | `compare PASS plan=009 vitest=2/2 auto_cases=4 traces=6 bin_sha256=1bc43925d8d206b3`；`vitest_pending_count:15`，`vitest_total_count:17`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `017`+`010`+`011` 单测 | `Push-Location D:/autostack/.wt/musk-017/auto-musk; python -B -m unittest -v tests/test_dsh_017_package_lifetime.py tests/test_dsh_010_cosmokit_index.py tests/test_dsh_011_verify_contract.py; Pop-Location` | 0 | `Ran 13 tests in 598.648s` — `OK`（`test_dsh_017_package_lifetime.py` 4/4、`test_dsh_010_cosmokit_index.py` 5/5、`test_dsh_011_verify_contract.py` 4/4 全通） |

`compare 010` 的 `auto-traces.jsonl` 实测 `LIFECYCLE_METRICS` 原样行：
- `baseline_live: 7`、`live_rounds: [7, 7, 7]`、`slots: [1034, 5007, 5007, 5007]`、`reusable: [5000, 5000, 5000]`、`reclaimed: [5000, 5000, 5000]`、`total_allocs: 17537`、`total_reclaimed: 17537`、`leak_live: [407, 807, 1207]`、`post_cleanup_live: 7`、`accounting_ok: true`、`flat_live: true`、`slots_reused: true`、`gc_runs: 11`。

---

## 3. 逐项源码与规范核查（AC-01～AC-04）

### AC-01 / V-01：包布局、40 项运行时桶导出与完整类型导出

- **[`vendor/cosmokit/pac.at`](../../vendor/cosmokit/pac.at)**：干净存在（`name: "cosmokit"`、`version: "0.1.0"`、`api: "rust"`）。
- **[`vendor/cosmokit/src/index.at`](../../vendor/cosmokit/src/index.at)**（共 141 行）：全部导出均为 `pub use <module>.<symbol>`（无任何本地函数/类型定义或包装函数），完整重导出 40 项上游运行时导出及 `Never`、`ExtractResult`、`MaybeArray`、`Promisify`、`Dict`、`Awaitable`、`IntersectLeft`/`IntersectRight`/`IntersectBoth`/`IntersectPair` 等类型。
- **[`tools/dsh/probes/cosmokit-index-types.ts`](../../tools/dsh/probes/cosmokit-index-types.ts)**：覆盖 `Promisify`、`MaybeArray`、`Get`、`Extract`、`Intersect`、`Awaitable`、`Dict` 等正例与 `@ts-expect-error` 反例（含 `Promisify<number>` 拒收字符串 Promise 与 `MaybeArray<number>` 拒收字符串元素）；`compare 010` 中 `type_probe` 退出码 `0`。
- **`test_dsh_017_package_lifetime.py::test_v01`**：在 `vendor/cosmokit/pac.at` 原仓包布局下编译运行 `CONSUMER_40_AT`，确认 `proof.engine == "a2r"`、`legacy_dispatches == 0` 且输出 `CONSUMER_40_OK`；同时验证 `Promisify<int>.resolve("wrong")` 编译失败，以及删除别名 `hyphenate`、删除类型导出 `Promisify`、错绑模块 `misc.param_case` 三组负控均编译失败（前两者并触发 `check-source 010` 失败）。

### AC-02 & AC-03 / V-02～V-04：活根所有权、代际防悬垂、可达边与内存实测

- **[`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at)**：
  - **代际防悬垂**：`_js_slot_gen` 在首次分配置 `1`、`alloc_container` 复用 `_js_free_slots` 时递增并写入 `obj.__gen`；`container_raw_alive`（第 245–256 行）、`assert_handle_alive`（第 258–269 行）、`js_handle_is_live`（第 271–273 行）及 `unbox_js_val`（第 502–513 行）严格校验 `_js_slot_live.get(cid) && _js_slot_gen.get(cid) == gen`，失活或复用后访问抛出 `"ReferenceError: Stale JsVal handle accessed after slot reclamation/reuse"`（`trap:LangError`）；`same_ref`（第 1925–1939 行）先验两边 `container_raw_alive` 再比较 `cid` 与 `gen`。
  - **正常消费者根生命周期**：`_js_root_scopes` 与 `js_root_scope_enter` / `js_root_scope_pin` / `js_root_scope_exit` / `js_heap_safepoint` / `js_heap_set_auto_gc` / `js_heap_gc_runs`（第 401–460 行）构成正常生命周期，消费者代码无需调用测试专用 `js_heap_collect`。
  - **可达边补齐**：`js_heap_collect_internal`（第 305–395 行）覆盖根句柄与所有活动 `scope.refs`、`JS_FUNC`（`fid == 2` 闭包捕获 `cell.current`）、`JS_ARRAY`/`JS_FROZEN_ARRAY` 元素、`JS_OBJECT` 的 `proto`、`OBJ_ARRAY_BUFFER_VIEW` 的 `backing`、自有普通属性 `entry.value` 以及访问器 `ACC_GET_CONST` 的 `arec.const_val`。
- **工作集与反例核验**：`test_dsh_017_package_lifetime.py::test_v04` 通过 Windows `psapi.GetProcessMemoryInfo` 实采活进程 6 阶段（`warmup`/`round1`/`round2`/`round3`/`leak_retained`/`post_release`）的 `WorkingSetSize` 与 `PrivateUsage`，核对 `alloc - reclaim == live`、活跃集恢复基线、`round3` 工作集有界；`test_dsh_011_verify_contract.py` 验证 7/7 审计反例已闭合；`test_dsh_017_package_lifetime.py::test_v04` 验证 `types.toml` `vitest_attribution` 17 项归属与 `dsh.lock` 7 个唯一 Cosmokit 源文件不重复计数。

### SD-01 与 `index.toml` 交接检查

- **[`docs/designs/014-native-harness.md`](../../docs/designs/014-native-harness.md)** §2.1 第 46 行已按 SD-01 更新，登记 `vendor/cosmokit/pac.at` 独立消费者、40 项导出、`Never`/`ExtractResult`/`MaybeArray`/`Promisify`、`_js_slot_gen`、`js_root_scope_*`、`js_heap_safepoint`、`ACC_GET_CONST`、`GetProcessMemoryInfo` 及 R2-A 七个源文件全部闭合交接 R2-B (`PLAN-018`)。
- **[`upstream/maps/vendor/cosmokit/src/index.toml`](../../upstream/maps/vendor/cosmokit/src/index.toml)**：`[[type_exports]]`（第 403–588 行）、`[auto_only_helpers]`（第 609–633 行）、`[gaps]`（第 635–636 行，跨包 `dep cosmokit` `Text/source.unsupported` 按设计 §4 登记）及 `[r2b_handoff]` 中 `F-2` `other_multi_dep_consumer = "vendor/logger-console/src/shared.ts (depends on @deepseek-ai/cordis + @deepseek-ai/cosmokit + @deepseek-ai/schemastery; schedule after schemastery & cordis)"`（第 655 行）均已准确登记。

---

## 4. `$env:TEMP` 独立双消费者交错 A2R 实测

在 `$env:TEMP` 新建独立包目录，复制 `vendor/cosmokit/pac.at` 与 `vendor/cosmokit/src/*.at`，编写独立入口 `src/adhoc_review.at`，仅使用 `js_root_scope_enter`、`js_root_scope_pin`、`js_root_scope_exit` 与 `js_heap_safepoint`（全程未调用 `js_heap_collect`），以 `AUTO_ACE_RUST=ace` 调用 `auto.exe rust src/adhoc_review.at` 并由 `rustc --edition 2021` 编译执行：

- **构建与 A2R proof**：`AUTO_CODEGEN_EXIT=0`（`[a2r] project form: 8 modules -> rust/src (entry adhoc_review)`），`proof.json` 为 `{"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`，`RUSTC_EXIT=0`，`RUN_EXIT=0`。
- **实测原样输出**：
  - `ADHOC_RESULT|rec_a=1|sp_rec=0|cid_a=1|cid_b2=1|slot_reused=true|shared_ok=true|a_dead_after_exit=true|a_live_after_reuse=false|same_ref_after_reuse=false|gc_runs=2|allocs=4|reclaimed=1|live=3`
  - `BEFORE_TRAP`
  - `trap:LangError`（后续 `AFTER_TRAP_UNEXPECTED` 未执行）
- **核验要点**：Consumer A 退出后（`rec_a=1`），共享对象 `shared_obj` 在 Consumer B 仍然存活且可读取（`shared_ok=true`）；`obj_a` 原槽位 `cid_a=1` 被 Consumer B 新分配 `obj_b2` 复用（`cid_b2=1`，`slot_reused=true`）；复用后 `js_handle_is_live(obj_a) == false`、`obj_a.same_ref(obj_b2) == false`，且访问 `obj_a.get_str("k")` 立即触发 `trap:LangError`；测试结束后临时目录已清理（`TEMP_CLEANED=True`）。

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **V-05 全批范围提示**：本轮 T-06 独立复审按任务范围独立执行了 `010`、`003`、`009` 的 `check-source` 与 `compare` 及 `test_dsh_017_package_lifetime.py` / `test_dsh_010_cosmokit_index.py` / `test_dsh_011_verify_contract.py`（13 项全通）；其余编号（`001`、`002`、`004`～`008`）由合入阶段 T-07 或全量发现回归统一复验，未在本轮复审报告中重复宣称本轮重跑。
2. **显式作用域协议与跨包依赖边界**：当前 Auto 原生侧根所有权依托显式 `js_root_scope_enter`/`pin`/`exit` 与 `js_heap_safepoint`（需注意在消费者代码中避免使用 Auto 保留字如 `shared` 作为局部变量名），且外部跨包 `dep cosmokit` 与 `tests/*.at` 入口的 `Text/source.unsupported` 边界已在 `index.toml` `[gaps]` 显式登记，后续 R2-B（`PLAN-018`）接入时按该登记跟进。
