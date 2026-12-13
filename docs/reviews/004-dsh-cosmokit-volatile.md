---
plan_id: PLAN-004
plan_revision: 1
stage: review
task_id: T-05
reviewed_commit: 6418ca098c864c687dd59434380f5da27c55beb5
reviewed_sha: 6418ca098c864c687dd59434380f5da27c55beb5
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
---

# PLAN-004 独立复审报告 · CosmoKit Volatile 配置快照与引用更新

> **复审结论**：**`outcome: pass`**（`reviewed_commit: 6418ca098c864c687dd59434380f5da27c55beb5`，`plan_revision: 1`，`blocking_findings: 0`，无 S1–S3 阻塞项，仅 2 项 S4 非阻塞提示）。

- **Plan**：[004-dsh-cosmokit-volatile.md](../plans/004-dsh-cosmokit-volatile.md)（`plan_id: PLAN-004`，`plan_revision: 1`，`status: in-progress`，`current_step: 4 / 6`）
- **复审任务**：T-05（`owner_stage: review`，AC-01～04）
- **Worktree**：`D:/autostack/.wt/musk-004/auto-musk`（分支 `plan-004-dev`）
- **reviewed_commit / reviewed_sha**：`6418ca098c864c687dd59434380f5da27c55beb5`（`feat(dsh-004): port vendor/cosmokit/src/volatile.ts to pure Auto with TS/Auto parity verification`，12 files changed, +1767/-27）
- **上游冻结基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审约束遵守**：全部源码、测试、`upstream/dsh.lock`、`upstream/maps/**`、`tools/dsh/**`、`docs/designs/**` 与 `docs/plans/004-dsh-cosmokit-volatile.md` 严格只读；全程使用 `python -B`（工作树内无 `__pycache__`）；未创建任何 junction/symlink；未执行 `git commit` / `rebase` / `merge`；唯一仓内写入为本复审报告 `docs/reviews/004-dsh-cosmokit-volatile.md`。

---

## 1. 复审命令与实测结果

以下全部命令均在 `D:/autostack/.wt/musk-004/auto-musk` 上于本复审会话独立执行，未修改任何源码或测试：

| 命令 | 退出码 | 耗时 | 关键实测输出 |
|---|---|---|---|
| `git rev-parse HEAD` & `git status --short` & `git show --stat 6418ca09...` | 0 | — | `HEAD` 确为 `6418ca098c864c687dd59434380f5da27c55beb5`；复审前工作树干净；仅含 12 个对应文件（+1767/-27） |
| `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-004/auto-musk`（前后两次） | 0 | <1 s | `wt-guard: clean — D:\autostack\.wt\musk-004\auto-musk 下无任何 reparse point` |
| `python -B tools/dsh/verify.py check-source 004 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-004/auto-musk` | 0 | — | `check-source PASS plan=004 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9` |
| `python -B tools/dsh/verify.py compare 004 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-004/auto-musk --keep-rc` | 0 | 1m09s | `compare PASS plan=004 vitest=1/1 auto_cases=5 traces=8 bin_sha256=52033975acae0d9a`；`vitest_total_count=17`、`vitest_pending_count=16`、`exits.type_probe=0`、`first_diff=null`（事后已清理保留目录） |
| `python -B -m unittest -v tests/test_dsh_004_cosmokit_volatile.py` | 0 | 306.718 s（5m07s） | `Ran 8 tests in 306.718s — OK`（含源/许可/blob/符号负控、`VolatileSnapshot<int>` 编译期正反例、双端对照与 3 项变体负控） |
| `python -B tools/dsh/verify.py compare 003 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-004/auto-musk` | 0 | 4m22s（003/002/001 连跑） | `compare PASS plan=003 vitest=skip(probe) auto_cases=5 traces=25 bin_sha256=c3563029be0955df` |
| `python -B tools/dsh/verify.py compare 002 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-004/auto-musk` | 0 | — | `compare PASS plan=002 vitest=2/2 auto_cases=5 traces=16 bin_sha256=81ca7cc534dc4fa9` |
| `python -B tools/dsh/verify.py compare 001 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-004/auto-musk` | 0 | — | `compare PASS plan=001 vitest=7/7 auto_cases=8 traces=79 bin_sha256=ef4db759771d676e` |
| 独立 OS 临时目录 Auto 探针（`dsh004-rev-probe-*`，`misc.at` + `volatile.at` + `volatile_consumer.at`） | 0（负控编译退出 1） | — | `PROBE_SEQ=v1,v2,v3\|same01:true\|same0t:true`、`PROBE_CYCLE_SHARED=len:2\|p0:left.live\|p1:right.live`、`PROBE_FAILED_CAND=cyc:false\|custom:false\|after:v3`、`PROBE_SPOOF=spoof:false\|target:true`；`VolatileSnapshot<int>.value = 99` 编译拒绝退出 1（`source.immutable-field`） |

### 工具链与产物哈希记录（来自本次 `source-check.json` / `compare-receipt.json`）

- **工具版本**：
  - `auto`：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`D:\autostack\auto-man\target\debug\auto.exe`）
  - `rustc`：`rustc 1.98.0 (88d9e12ae 2026-08-18)`
  - `node`：`v25.2.1`
  - `pnpm`：`11.6.0`
- **A2R 代码生成证明（`compare-receipt.json` `proof`）**：`schema = auto.plan982.rust.proof/1`，`engine = a2r`，`a2r_dispatches = 1`，`legacy_dispatches = 0`。
- **关键文件 SHA-256**：
  - `upstream/licenses/cosmokit-LICENSE`：`034fb52b1d57360ecbae6cb1632a88f86fd7c3d3f5631a5f082710203dda0be7`（1071 字节）
  - `tools/dsh/probes/cosmokit-volatile.ts`：`190030d727f8015ca096a86a6cae9e14d587af5d0880deb20808c37301e701ff`（9592 字节）
  - `tools/dsh/probes/cosmokit-volatile-types.ts`：`dc714724f5b42411fc101136695cfee5b5af4b1232fd574e8748ecd0174bfb30`（976 字节）
  - `upstream/maps/vendor/cosmokit/src/volatile.toml`：`dd65d4f77a3c6521ee5f2cbe764dac883020aea95449b90b7b0fbd35bd25d600`（10104 字节）
  - `vendor/cosmokit/src/misc.at`：`71db7f55ea0063195bffaa9b309847109a657e71bdf5c356409ab874ba80d53d`（1200 行）
  - `vendor/cosmokit/src/volatile.at`：`8f2f77441e9c29cf7c7248f1e1d237c3b0b403d933430635be10fc7f7962db8d`（277 行）
  - `vendor/cosmokit/tests/volatile.spec.at`：`0f6638ade97189769d7eba8a97a4a607448d5324c856a6f1d2bd336a31baa0ee`（407 行）
  - `vendor/cosmokit/tests/volatile_consumer.at`：`816032f51991c1c27d8608671feaa2c4abd34e7e1653d6ac8e324df0fb392f44`（50 行）
  - 编译产出原生可执行文件 `volatile-verify.exe`：`52033975acae0d9a7b436caddfa2b4335a75abdd159bec909ff514eaebe136ec`

---

## 2. 上游来源与清单真实性核验（DSH RC `9c2670d3`）

直接对照 `D:/github/deepseek-harness` 冻结提交 `9c2670d3bce5275e0d1610272958121af87787bb`：

| 对象 | `upstream/dsh.lock` / `volatile.toml` 声明 | `git -C D:/github/deepseek-harness rev-parse/show 9c2670d3:...` 实测 | 结论 |
|---|---|---|---|
| `vendor/cosmokit/package.json` | `68a8153db08b194a688a51684f512eeeb4ff0928` | `68a8153db08b194a688a51684f512eeeb4ff0928` | ✅ |
| `vendor/cosmokit/LICENSE` | `9fdec8c979b135b9433ad31949828f42a8eaa8a6` | `9fdec8c979b135b9433ad31949828f42a8eaa8a6`；本地 `upstream/licenses/cosmokit-LICENSE` 1071 字节与上游逐字节一致（`exact_match=True`） | ✅ |
| `vendor/cosmokit/src/volatile.ts` | `a64c35f253e1619c20b8f95ee32fab0e1eb2684b` | `a64c35f253e1619c20b8f95ee32fab0e1eb2684b` | ✅ |
| `scripts/volatile-config.spec.ts` | `75d2a5f1f60df22d26f7b74b82c318be31cdb170` | `75d2a5f1f60df22d26f7b74b82c318be31cdb170` | ✅ |

- **工作区清单与无依赖边核验**：`workspace-graph.json` 统计 **397** 份成员清单（`packages` 374、`vendor` 9、`native` 6、`apps` 5、`benchmarks` 1、`python` 1、`website` 1）。叶 `004`（`vendor/cosmokit/src/volatile.ts`）`static_imports: []`，`manifest_edges.runtime: []`（无外部运行时依赖）。
- **上游 Vitest 过滤执行与双端探针**：`compare 004` 在隔离 RC 副本中执行 `pnpm install --frozen-lockfile --ignore-scripts --filter @deepseek-ai/cosmokit... --filter @deepseek-ai/schemastery... --filter @deepseek-ai/cordis...` 与 `pnpm exec vitest run scripts/volatile-config.spec.ts -t "enumerates references through shared config containers"`，直接通过第 121 行叶用例（`vitest=1/1`，`vitest_pending_count=16`，`vitest_total_count=17`）；`tsc --noEmit --strict` 类型探针（`cosmokit-volatile-types.ts`，含 4 组 `@ts-expect-error`）与直接导入 RC `volatile.ts` 的运行时探针（`cosmokit-volatile.ts`，5 组 / 8 步轨迹）均以退出码 0 通过。

---

## 3. AC-01～04 与 V-01～04 逐项核验表

| 判据 | 要求摘要 | 实测证据 | 结论 |
|---|---|---|---|
| **AC-01 / V-01** | 共享引用路径与枚举顺序与 RC 一致：两份 `shared` 均产出 `["list","0","live"]`、["list","1","live"]`、相同 `ref`、跳过 `config.self` 环与 `opaque URL`、根引用产生 `[[]]` | `vitest` 第 121 行直测 1/1 通过；`run_case_1`（2 步）与 TS 探针逐字段一致：`len=2`、`paths=[["list","0","live"],["list","1","live"]]`、`refs=["obj#0","obj#0"]`、`same_ref=true`、`nested_val="value"`、`root_len=1`、`root_path=[]`、`root_same=true`、`prim_len=0`、`opaque_len=0` | ✅ |
| **AC-02 / V-02 / V-03** | 深复制与深度冻结且原输入可写；祖先环/函数/非普通对象精确 `TypeError` 与消息；兄弟共享 DAG 允许；`VolatileSnapshot` / `Volatile` / 跨模块 `Symbol.for` 识别与伪键拒绝 | `run_case_2`（2 步）验证深复制、`root_frozen=true`/`arr_frozen=true`/`nested_frozen=true`、根/数组/子对象写入均被拦截且原输入 `input_item0=99`/`input_meta_count=77` 可改、兄弟共享 `dag` 两分支均冻结为 `"leaf"`；`run_case_3`（1 步）6 组 `TypeError` 消息与 TS 探针逐字相同；`cosmokit-volatile-types.ts` `tsc` 通过，Auto `test_auto_compile_time_volatile_snapshot_readonly_positive_and_negative` 正例编译通过、写 `VolatileSnapshot<int>.value = 99` 被 `source.immutable-field` 拒绝 | ✅ |
| **AC-03 / V-03 / V-04** | `updateVolatile` 保持 `target` 引用身份、旧快照隔离、多次 `get()` 返回同一快照身份、后续更新 `source` 不污染 `target`、失败候选不修改 `target`、3 项变体负控被捕获 | `run_case_4`（2 步）验证 `same_target_ref=true`、`old_count=1`/`old_tag="v1"`、`old_still_distinct=true`、`twice_get_same_snap=true`、`target_after_src_update=2`、`candidate_committed=false`、`target_after_fail_count=2`；`run_case_5`（1 步）验证跨模块 `make_foreign_volatile` 互认、`"cosmokit.volatile.write"` 字符串伪键 `is_vol_spoof=false` 且被 `volatile_entries` 跳过；`test_v04_mutation_negative_controls` 全部 3 项变体（全局 `visited`、替换而非写槽、浅复制无冻结）均在 `compare 004` 中被捕获失败 | ✅ |
| **AC-04 + T-05** | 独立复审核实源码、映射、17 条原测归属、生成 Rust、独立探针与 `001`–`003` 无回归 | `misc.at` / `volatile.at` / `volatile_consumer.at` / `volatile.spec.at` 100% 纯 Auto（零 `use.rs` / `extern "C"`）；`generated.rs` 无 stub；17 条原测全部分配；`compare 001`–`003` 全过；独立临时探针全过 | ✅ |

---

## 4. 上游 `scripts/volatile-config.spec.ts` 全 17 条 Vitest 断言归属核验

逐条核对 `D:/github/deepseek-harness` `9c2670d3:scripts/volatile-config.spec.ts` 全部 `it` / `it.each` 断言（共 17 条，与 `vitest-report.json` `vitest_total_count=17` 一致）与 `upstream/maps/vendor/cosmokit/src/volatile.toml` `[[upstream_spec_disposition]]`：

| # | 原测行号（`spec.ts`） | 断言摘要 | `volatile.toml` 声明的 `scope` | 声明归属 `owner` | 复审核对结论 |
|---|---|---|---|---|---|
| 1 | L10 | `parses references with defaults and absent values while preserving schema metadata` | `deferred-R2` | `vendor/schemastery/src/index.ts` | ✅ 属实（`Config({})`、`.simplify()`、`.toJSON()`、`autofix` 等均属 Schemastery） |
| 2 | L32 | `copies and freezes data snapshots without freezing the input` | `semantics-mirrored-via-probe-full-schema-in-R2` | `vendor/cosmokit/src/volatile.ts + vendor/schemastery/src/index.ts` | ✅ 属实（底层 `snapshot`/冻结/循环/非普通对象已由 `run_case_2`/`3` 覆盖，Schemastery `Config`/`z.any().volatile()` 包装归 R2） |
| 3 | L47–48 | `rejects array placements even when input omits the field` | `deferred-R2` | `vendor/schemastery/src/index.ts` | ✅ 属实（`validateVolatileSchema` 放置校验；见 F-2 注行号 47 vs 48） |
| 4 | L49 | `rejects dict placements even when input omits the field` | `deferred-R2` | `vendor/schemastery/src/index.ts` | ✅ 属实 |
| 5 | L50 | `rejects union placements even when input omits the field` | `deferred-R2` | `vendor/schemastery/src/index.ts` | ✅ 属实 |
| 6 | L51 | `rejects tuple placements even when input omits the field` | `deferred-R2` | `vendor/schemastery/src/index.ts` | ✅ 属实 |
| 7 | L52 | `rejects intersect placements even when input omits the field` | `deferred-R2` | `vendor/schemastery/src/index.ts` | ✅ 属实 |
| 8 | L53 | `rejects transform placements even when input omits the field` | `deferred-R2` | `vendor/schemastery/src/index.ts` | ✅ 属实 |
| 9 | L54 | `rejects nested placements even when input omits the field` | `deferred-R2` | `vendor/schemastery/src/index.ts` | ✅ 属实 |
| 10 | L59 | `rejects repeat wrapping and supports an entire array or union as a value` | `deferred-R2` | `vendor/schemastery/src/index.ts` | ✅ 属实（`z.string().volatile().volatile()` 与 `z.array`/`z.union`） |
| 11 | L67 | `retains ordinary fields and secret traversal in serialized schemas` | `deferred-R2` | `vendor/schemastery/src/index.ts + packages/settings/settings/src/redact.ts` | ✅ 属实（`schema.toJSON()` 与 `redactSecrets`） |
| 12 | L76 | `accepts metadata-free serialized nodes and checks their nested volatile declarations` | `deferred-R2` | `vendor/schemastery/src/index.ts` | ✅ 属实 |
| 13 | L85 | `resolves recursive lazy schemas only for the supplied data` | `deferred-R2` | `vendor/schemastery/src/index.ts` | ✅ 属实（`z.lazy` 校验） |
| 14 | L99 | `ignores reference contents while retaining ordinary differences` | `deferred-R2` | `vendor/cosmokit/src/types.ts (deepEqual) + vendor/schemastery/src/index.ts` | ✅ 属实（`deepEqual` 尚未在 R1 移植） |
| 15 | L121 | `enumerates references through shared config containers without descending into snapshots or cycles` | `ported-in-R1-PLAN-004` | `vendor/cosmokit/src/volatile.ts (verified directly by Vitest -t and run_case_1)` | ✅ 属实（Vitest `-t` 与 `run_case_1` 双端直验） |
| 16 | L133 | `compares sparse array slots as undefined in both directions` | `deferred-R2` | `vendor/cosmokit/src/types.ts (deepEqual)` | ✅ 属实（`deepEqual` 归属 `types.ts`） |
| 17 | L146 | `reports unsupported volatile values as validation issues with their path` | `deferred-R2` | `vendor/schemastery/src/index.ts` | ✅ 属实（`z.ValidationError` 与 `$.block.when` 路径报错） |

---

## 5. 纯 Auto 源码与生成 Rust 代码审计

### 5.1 纯 Auto 边界与 `misc.at` 容器堆索引核验

- **零 Rust FFI / 原生注入**：全文扫描 `vendor/cosmokit/src/misc.at`（1200 行）、`vendor/cosmokit/src/volatile.at`（277 行）、`vendor/cosmokit/tests/volatile.spec.at`（407 行）与 `vendor/cosmokit/tests/volatile_consumer.at`（50 行），确认 **0 处 `use.rs`**、**0 处 `extern "C"`**。
- **`misc.at` 容器堆索引装箱（`JS_BOX_REF` / `JS_FROZEN_ARRAY`）**：
  - `alloc_container` 为每个 `JS_ARRAY`/`JS_OBJECT` 分配全局 `_js_heap` 中的递增 `cid`，在数组槽位（`arr_push`/`arr_set`）、属性槽（`set_prop_desc`/`define_property`）与原型字段（`of_object_with_proto`）内部通过 `box_js_val` 存为 `{ "__tag": JS_BOX_REF, "cid": cid }`，读取时经 `unbox_js_val` 取回同一底层 `A2xDyn`（`Rc`）。
  - 由此在不弱化 `auto-lang` `A2xObject` `ObjectCycle` 运行时守卫的前提下，使 JS 对象自环（`cyc.self = cyc`）与数组自环能够合法构造并通过 `same_ref`（`Rc::ptr_eq`）保持精确身份；`freeze()` 将数组标记为 `JS_FROZEN_ARRAY`，`arr_push` / `arr_set` 写入即触发 `"TypeError: Cannot assign to read only property of frozen array"`，而 `tag()` 对外仍返回 `JS_ARRAY`。
- **`volatile.at` 语义核验**：
  - `write_symbol()` 使用 `JsSymbol.for_key("cosmokit.volatile.write")` 跨模块互认；`VolatileSnapshot<T>` 以 `#[readonly] pub value T` 在编译期拦截字段写入。
  - `snapshot_inner` 按 `JS_FUNC` -> 非对象/非数组标量 -> `list_has_ref(ancestors, value.raw)` 祖先环 -> `child_anc = clone_dyn_list_plus(...)` -> 数组递归冻结 / `is_plain_or_null_proto()` 检查 + 普通对象递归冻结的顺序实现，错误类型与消息与 TS `volatile.ts` 逐字一致，同时保留兄弟共享 DAG 的合法性。
  - `volatile_visit` 优先判定 `is_volatile(value)`（命中即停止下钻，返回路径副本与 `value` 引用），再过滤非容器、`list_has_ref(ancestors, value.raw)` 与非普通/非空原型对象，数组索引通过 `int_to_str(i)` 转字符串，与 `volatileEntries` 逐分支一致。
  - `update_volatile` 校验 `target`/`source` 均满足 `is_volatile` 后，通过私有 `WritableVolatileBox` 实现 `WritableVolatile.write_snapshot` 更新 `cell.current = box_js_val(next)`，保持 `target` 引用身份不变。

### 5.2 生成 Rust 代码（`generated.rs`）审计

检查 `--keep-rc` 保留目录 `C:\Users\zhaop\AppData\Local\Temp\dsh-cmp-004-96y722xs\auto-pkg\rust\src\generated.rs`（4947 行，检查后已连同临时目录清理）：

- **100% A2R 产出**：`compare-receipt.json` 中 `proof` 为 `engine = "a2r"`、`a2r_dispatches = 1`、`legacy_dispatches = 0`；`generated.rs` 中 `extern "C"` 计数为 **0**，无任何手写 stub。
- **`volatile_consumer.at` 实化验证**：
  - `make_foreign_volatile`（`generated.rs:4581-4616`）编译为真实 Rust 函数 `fn_p3_appm17_volatile_consumer_make_foreign_volatile`，依次调用 `fn_t3_appm4_misc_JsSymbol_for_key("cosmokit.volatile.write")`、`fn_p3_appm4_misc_box_js_val`、构建 `a2x_obj_new` 的 `cell` 与 `write_fn_raw`、经 `a2x_dyn_share` 共享 `Rc`、调用 `fn_t3_appm4_misc_JsVal_set_prop` 挂接 symbol 槽并通过 `fn_t3_appm4_misc_JsVal_freeze` 冻结返回。
  - `commit_validated_candidate`（`generated.rs:4619-4645+`）编译为真实 Rust 函数 `fn_p3_appm17_volatile_consumer_commit_validated_candidate`，在 `try` 保护循环中依次调用 `fn_p3_appm8_volatile_create_volatile(&l1_candidate)` 与 `fn_p3_appm8_volatile_update_volatile(&l0_target, &l7_src)`，捕获 `AutoTrap::LangError | AutoTrap::ListIndex | AutoTrap::TextIndex` 后安全返回 `false` 而不触碰 `target`。
  - `WritableVolatileBox`（`generated.rs:57, 4112-4120, 4570-4576, 4843-4869`）与 `VolatileView` / `WritableVolatile` witness 枚举均完整物化。

---

## 6. 独立 OS 临时目录 Auto 探针（T-05 必验）

在工作树外隔离 OS 临时目录（`dsh004-rev-probe-*`，`TemporaryDirectory` 退出即自动清理）直接复制导入 `misc.at`、`volatile.at` 与 `volatile_consumer.at`，经 `auto.exe rust src/main.at`（`AUTO_ACE_RUST=ace`）与 `rustc --edition 2021` 编译运行：

1. **多次连续提交（`v1 -> v2 -> v3`）与身份/旧快照隔离**：
   - 对同一 `target` 依次执行 `create_volatile(v1)` -> `update_volatile(target, v2)` -> `update_volatile(target, v3)` 并各自保存 `snap_v1`、`snap_v2`、`snap_v3`：
   - 实测输出 `PROBE_SEQ=v1,v2,v3|same01:true|same0t:true`，3 份历史快照分别保持 `"v1"`、`"v2"`、`"v3"`，同时枚举出的两处引用与原 `target` 保持同一引用身份。
2. **共享容器 + 环组合枚举（`cyc.self = cyc` 与 `left`/`right` 共享 `shared_box`）**：
   - 构造 `root = { cyc, left: shared_box, right: shared_box, spoof }`（`cyc.self = cyc`，`shared_box` 含 `live: target`）：
   - 实测输出 `PROBE_CYCLE_SHARED=len:2|p0:left.live|p1:right.live`，在存在 `cyc` 自环的同一容器内不抛异常，准确产出两份非环路径。
3. **失败候选（自环对象与自定义原型对象）安全拒绝**：
   - 将 `bad_cyc`（`bad_cyc.self = bad_cyc`）和 `custom`（`JsVal.of_object_with_proto(proto)`）传入 `commit_validated_candidate(target, ...)`：
   - 实测输出 `PROBE_FAILED_CAND=cyc:false|custom:false|after:v3`，两次均返回 `false` 且 `target` 仍保持 `"v3"`。
4. **伪同名字符串键拒绝**：
   - 对挂有 `"cosmokit.volatile.write"` 字符串键的 `spoof` 对象：
   - 实测输出 `PROBE_SPOOF=spoof:false|target:true`，`is_volatile(spoof)` 为 `false` 且被 `volatile_entries(root)` 跳过。
5. **独立编译期负例**：
   - `VolatileSnapshot<int>.from_value(10); snap.value = 99` 经 `auto.exe rust src/main.at` 编译退出码 `1`，报错 `source.immutable-field cannot assign to readonly field 'value' of type 't3_appm8_volatile_VolatileSnapshot_int'`。

---

## 7. 发现列表

| ID | 严重度 | 类别 | 说明与位置 | 建议动作 |
|---|---|---|---|---|
| F-1 | S4（非阻塞） | 文档前置引用 | `docs/designs/014-native-harness.md:39` 已包含链接 `[交付报告](../reports/004-dsh-cosmokit-volatile.md)`，该报告按流程在 T-06 创建，当前工作树中尚未生成 | T-06 合入阶段务必按该路径生成 `docs/reports/004-dsh-cosmokit-volatile.md`，并同步更新 `docs/roadmaps/native-harness.md` 的 PLAN-004 状态列 |
| F-2 | S4（非阻塞） | 映射行号微差 | `upstream/maps/vendor/cosmokit/src/volatile.toml:146` 中 `array` 放置用例标注 `line = 47`（对应 `it.each([` 起始行，元素行位于第 48 行，其余 6 项 `it.each` 用例标注 49–54 元素行） | 保持现状即可，不影响 17 条用例归属与校验；如后续统一样式可微调为 `48` |

---

## 8. 交接建议

PLAN-004 在 committed baseline `6418ca098c864c687dd59434380f5da27c55beb5` 上通过全部 T-05 独立复审项，**`outcome: pass`**（`blocking_findings: 0`）。建议调度进入 **T-06（合入阶段）**：核实 `wt-guard.ps1`、rebase 到最新 `main`、快进合回、在主检出落地复验、生成 `docs/reports/004-dsh-cosmokit-volatile.md`、更新计划与路线状态并归档至 `docs/plans/archived/004-dsh-cosmokit-volatile.md` 后清理 worktree。
