---
plan_id: PLAN-010
plan_revision: 1
stage: review
task_id: T-05
reviewed_commit: "047aa94f8ccd0532c1ed136ad73cd68309f11bc9"
reviewed_sha: "047aa94f8ccd0532c1ed136ad73cd68309f11bc9"
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: "9c2670d3bce5275e0d1610272958121af87787bb"
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-14
---

# PLAN-010 独立复审报告 · CosmoKit 包入口、跨模块消费与资源验证

> **复审结论**：**`outcome: pass`**（`reviewed_commit: 047aa94f8ccd0532c1ed136ad73cd68309f11bc9`，`plan_revision: 1`，`blocking_findings: 0`，无 S1–S3 阻塞项，仅 3 项 S4 非阻塞提示）。

- **Plan**：[010-dsh-cosmokit-index.md](../plans/archived/010-dsh-cosmokit-index.md)（`plan_id: PLAN-010`，`plan_revision: 1`）
- **复审任务**：T-05（`owner_stage: review`，AC-01～04、V-01～05）
- **Worktree**：`D:/autostack/.wt/musk-010/auto-musk`（分支 `plan-010-dev`）
- **reviewed_commit / reviewed_sha**：`047aa94f8ccd0532c1ed136ad73cd68309f11bc9`（`feat(cosmokit): implement PLAN-010 barrel index, consumers, and GC verification`，14 files changed, +1981/-18）
- **上游冻结基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；工作树零未提交改动；`vendor/cosmokit/src/index.ts` blob `b6b7144168ae62cf1242fe051baa4ba35babcaa7`）
- **关联 `auto-lang` 落地提交**：`6108b366fad296fbda2f4f0c9781e427518f7a48`（`fix(a2x-rust): borrow module-global lists in place without cloning`）
- **复审约束遵守**：全部源码、测试、`upstream/dsh.lock`、`upstream/maps/**`、`tools/dsh/**`、`docs/designs/**` 与 `docs/plans/010-dsh-cosmokit-index.md` 严格只读；全程使用 `python -B`；未创建任何 junction/symlink；未执行 `git commit` / `rebase` / `merge`；全部临时检查目录已在检查后清理；唯一仓内写入为本复审报告 `docs/reviews/010-dsh-cosmokit-index.md`。

---

## 1. 复审命令与实测结果

以下全部命令均在 `D:/autostack/.wt/musk-010/auto-musk`（及工作树外独立 OS 临时目录）上于本复审会话独立执行，未修改任何源码或测试：

| 命令 | 退出码 | 耗时 | 关键实测输出 |
|---|---|---|---|
| `git -C D:/autostack/.wt/musk-010/auto-musk status -s` & `rev-parse HEAD` & `show --stat 047aa94` | 0 | — | 工作树干净（零未跟踪/未提交改动）；`HEAD` 为 `047aa94f8ccd0532c1ed136ad73cd68309f11bc9`（14 files changed, +1981/-18）；`D:/github/deepseek-harness` 工作树干净 |
| `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-010/auto-musk` | 0 | <1 s | `wt-guard: clean — D:\autostack\.wt\musk-010\auto-musk 下无任何 reparse point` |
| `python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-010/auto-musk` | 0 | — | `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41`（`source_blob=b6b7144168ae62cf1242fe051baa4ba35babcaa7`，`checked_symbols` 含 40 项 `reexport` + `is -> types.is_pred`） |
| `python -B tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-010/auto-musk` | 0 | 1m9s（含 `check-source`） | `compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=a18b9b544034ef05`；`exits={pnpm_install:0, vitest:null, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`、`ts_node_flags=["--experimental-transform-types"]`、`first_diff=null`、`proof.engine="a2r"`（`a2r_dispatches=1`、`legacy_dispatches=0`） |
| `python -B -m unittest -v tests/test_dsh_010_cosmokit_index.py` | 0 | 108.859 s | `Ran 5 tests in 108.859s — OK`（`test_v01_check_source_positive_and_barrel_graph`、`test_v01_negative_barrel_tampering_rejected`、`test_v01_to_v04_compare_parity_passes`、`test_v03_native_heap_lifecycle_and_positive_leak_control`、`test_v04_r2a_completeness_no_double_count_and_vitest_ledger` 全部通过） |
| 抽检：`python -B tools/dsh/verify.py compare 009 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-010/auto-musk` | 0 | 1m15s | `compare PASS plan=009 vitest=2/2 auto_cases=4 traces=4 bin_sha256=ae7fdbfc390a82f6`；`vitest_total_count=17`、`vitest_pending_count=15`、`exits={pnpm_install:0, vitest:0, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`、`first_diff=null`、`proof.engine="a2r"`（`a2r_dispatches=1`、`legacy_dispatches=0`） |
| 独立 OS 临时目录 `auto.exe rust src/main.at` 生成 Rust 审计 | 0 | — | `generated.rs` 共 `11911` 行、`extern "C"=0`、`VecDeque=0`；`fn_p3_appm4_misc_alloc_container` 中 `_js_free_slots`/`_js_heap`/`_js_slot_live` 直接通过 `&AGE_GLOBAL_*` / `&mut AGE_GLOBAL_*` 就地借用，无克隆（审计后已删除临时目录） |

### 工具链与产物哈希记录（实测 `Get-FileHash` 与 `compare-receipt.json`）

- **工具版本**：
  - `auto`：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`D:\autostack\auto-man\target\debug\auto.exe`）
  - `rustc`：`rustc 1.98.0 (88d9e12ae 2026-08-18)`
  - `node`：`v25.2.1`
  - `pnpm`：`11.6.0`
- **A2R 代码生成证明（`compare-receipt.json` `proof`）**：`schema = auto.plan982.rust.proof/1`，`engine = a2r`，`a2r_dispatches = 1`，`legacy_dispatches = 0`。
- **关键文件 SHA-256 与行数**：
  - `upstream/dsh.lock`：`BBC6E0E781FD68E60CD94AD6747554957C95C89FA847B15CF25D3BBCA663E754`（163 行）
  - `upstream/maps/vendor/cosmokit/src/index.toml`：`7821512AC57E720D8447C391E7E2CE666ACD5E15437E85AAA14FDAC4D24BB0AB`（480 行）
  - `vendor/cosmokit/src/index.at`：`B44585D2F74241F23A04238FAC85CF069EB40F49D0519252C62F7FF09B8C2B52`（108 行）
  - `vendor/cosmokit/src/misc.at`：`C10B3680A8664B1673E59258AC7398C7820CF34C23C3EE221A4269667E1BB8E9`（2403 行）
  - `vendor/cosmokit/src/time.at`：`3A049B302210B0E875DFD52D925FF2CE95AE2D715C0A800E3F7FEEDAEBFA7C60`（839 行）
  - `vendor/cosmokit/tests/index.spec.at`：`88D30F34B931F67B8B672ADF507C616E327F60442CCA217E486A019A1E902E9A`（335 行）
  - `vendor/cosmokit/tests/consumer_cordis_logger.at`：`ACAA83772ECEB0B785DF9439E9E6A17E95BC04CD2D4514A011CF4835F216778C`（41 行）
  - `vendor/cosmokit/tests/consumer_loader_schema.at`：`EF5E87E254FF1CD7BD5883A68DBB03B6C290FFCC030B6268A754B6B0D9CE697B`（60 行）
  - `tools/dsh/probes/cosmokit-index.ts`：`1801EFBAFFD8A3CA8EB358270CB8B7755037EFF67A18F2A18839CDFBDC6E0909`（261 行）
  - `tools/dsh/probes/cosmokit-index-types.ts`：`73CBFB6CF5687D236C6D16EF187FE04CE7EFB1A59B32E813A280AD93EFC3E748`（129 行）
  - `tools/dsh/verify.py`：`8FF94489501281B358A6B43160E82D65C7CC88F3DCD3804C7FA7BB6D91EA6BED`（1930 行）
  - `tests/test_dsh_010_cosmokit_index.py`：`37D9825425F0ED63D54E398142A40C5CA91261AD05E9022FA4FDDD5955737FB6`（187 行）
  - 本次 `compare 010` 编译产出原生可执行文件 `index-verify.exe`：`a18b9b544034ef05f181c5c5e6d06fb7174ade358460326290b3c40c3709186b`
  - 本次 `compare 009` 编译产出原生可执行文件 `types-verify.exe`：`ae7fdbfc390a82f67f757c0be5f3b3f4df03a8beb2be5fdc50a9f230add87fc2`

---

## 2. 上游来源、R2-A 完备性与 R2-B 依赖边界核验（DSH RC `9c2670d3`）

直接对照 `D:/github/deepseek-harness` 冻结提交 `9c2670d3bce5275e0d1610272958121af87787bb`：

| 计划 | 上游源文件 | `dsh.lock` / `index.toml` 声明 blob | `git -C D:/github/deepseek-harness rev-parse 9c2670d3:...` 实测 | 结论 |
|---|---|---|---|---|
| PLAN-003 | `vendor/cosmokit/src/misc.ts` | `11ed0a8597b12314f99cf39db10fec71cede8067` | `11ed0a8597b12314f99cf39db10fec71cede8067` | ✅ |
| PLAN-004 | `vendor/cosmokit/src/volatile.ts` | `a64c35f253e1619c20b8f95ee32fab0e1eb2684b` | `a64c35f253e1619c20b8f95ee32fab0e1eb2684b` | ✅ |
| PLAN-005 | `vendor/cosmokit/src/array.ts` | `18ed5e407fe6932b2ca9eb2267d63deffca3a8cf` | `18ed5e407fe6932b2ca9eb2267d63deffca3a8cf` | ✅ |
| PLAN-006 | `vendor/cosmokit/src/string.ts` | `6f7084488196e9d73075dfcdb72cd5998ba6dfe6` | `6f7084488196e9d73075dfcdb72cd5998ba6dfe6` | ✅ |
| PLAN-007 | `vendor/cosmokit/src/time.ts` | `6f9065493e56e8a5592704858a51a5d25f605a88` | `6f9065493e56e8a5592704858a51a5d25f605a88` | ✅ |
| PLAN-008 / 009 | `vendor/cosmokit/src/types.ts` | `0aab4420c16776750ae4c5891ec3d6c3a1a8231b` | `0aab4420c16776750ae4c5891ec3d6c3a1a8231b` | ✅ |
| PLAN-010 | `vendor/cosmokit/src/index.ts` | `b6b7144168ae62cf1242fe051baa4ba35babcaa7` | `b6b7144168ae62cf1242fe051baa4ba35babcaa7` | ✅ |
| 配套清单/许可/单测 | `package.json` / `LICENSE` / `scripts/volatile-config.spec.ts` | `68a8153db08b194a688a51684f512eeeb4ff0928` / `9fdec8c979b135b9433ad31949828f42a8eaa8a6` / `75d2a5f1f60df22d26f7b74b82c318be31cdb170` | 完全一致 | ✅ |

- **R2-A 去重闭环核查**：`git ls-tree --name-only 9c2670d3:vendor/cosmokit/src/` 共有 **7** 个源文件（`array.ts`、`index.ts`、`misc.ts`、`string.ts`、`time.ts`、`types.ts`、`volatile.ts`）；`dsh.lock` `003`–`010` 全部覆盖且 `types.ts` 仅计 1 份唯一源文件（由 `008` 与 `009` 共享映射，无重复计数）；`001`–`010` 全部 `check-source` 通过。
- **`scripts/volatile-config.spec.ts` 17 项 Vitest 账本核查**（`types.toml` `[vitest_attribution]`）：
  - `PLAN-004`：1 项（line 121）；
  - `PLAN-009`：2 项（lines 99 & 133，本轮抽检 `compare 009` 实测 `vitest=2/2` / `vitest_total_count=17`）；
  - R2-B 待验：14 项（`describe('volatile schemas')` 13 项 + line 145 `z.date().volatile()` 校验错误路径 1 项），归属后续 Schemastery / Cordis 阶段，未错计或虚报。
- **R2-B 交接边界核查**（对照 `D:/github/deepseek-harness` `9c2670d3` 源码 import）：
  - `vendor/schemastery/package.json` 仅依赖 `@standard-schema/spec` 与 `@deepseek-ai/cosmokit`，确为独立叶子候选（`index.toml:478` `next_standalone_leaf`）。
  - `vendor/cordis/src/`（`context.ts`、`events.ts`、`fiber.ts`、`index.ts`、`logger.ts`、`reflect.ts`、`registry.ts`、`service.ts`、`utils.ts`）9 文件互导构成强连通分量，外部仅依赖 `@deepseek-ai/cosmokit` 与 `@standard-schema/spec`（`index.toml:479` `next_scc_package`）。
  - `vendor/logger-console/src/shared.ts:1-3` 同时导入 `@deepseek-ai/cordis`、`@deepseek-ai/cosmokit` 与 `@deepseek-ai/schemastery`（见发现 F-2）。

---

## 3. AC-01～04 与 V-01～05 逐项核验表

| 判据 | 要求摘要 | 实测证据 | 结论 |
|---|---|---|---|
| **AC-01 / V-01** | `index.at` 仅用 `pub use` 暴露全 40 个上游运行时导出 + 配套类型/辅助；`verify_barrel_reexports` 沿源边校验绑定与来源并拒绝缺失/仅注释/错绑/本地遮蔽 | `index.at`（108 行）全为 `pub use` 声明，无本地 `pub fn/type/const/spec/enum`；`check-source 010` PASS（`symbols=41` = 40 `reexport` + `is -> types.is_pred`）；`cosmokit-index.ts` 与 `index.spec.at` 均枚举 40 个运行时名称且 `first_diff=null`；`cosmokit-index-types.ts` 通过 `tsc --noEmit --strict`（含 2 处 `@ts-expect-error`）；`test_v01_negative_barrel_tampering_rejected` 拦截全部 4 类桶篡改及 `--commit HEAD` | ✅ |
| **AC-02 / V-02** | 独立消费者只通过 `index` 导入，观察同一份模块状态（`Time.timezone_offset`、`Volatile` 引用身份与更新、不可枚举隐藏属性） | `consumer_cordis_logger.at`（8 项 `use index.*`）与 `consumer_loader_schema.at`（13 项 `use index.*`）无任何子模块直接导入；`case_2`（`seen_tz=-330`、`updated="beta"`、`seen_from_a="beta"`、`same_ref`、`!prop_enumerable("_secret")`）与 `case_4`（`cordis_lbl="web-socket-client"`、`log_line="2024-02-29 08:09:05.007 +1m"`、`schema_hex="deadbeef"`）与 TS 零差异 | ✅ |
| **AC-02 / V-03** | 预热后 3×1000 瞬态对象图（含数组、自环、克隆、Volatile）在 `js_heap_collect` 后活跃槽位持平、槽位复用、留存根值与身份不变，正泄露对照单调增长 | `test_v03_native_heap_lifecycle_and_positive_leak_control` 与 `compare 010` `auto-traces.jsonl` 实测：`LIFECYCLE_METRICS`: `baseline_live=7`, `live_rounds=[7,7,7]`, `slots=[1034,5007,5007,5007]`, `reusable=[5000,5000,5000]`, `reclaimed=[5000,5000,5000]`, `total_allocs=17534`, `total_reclaimed=17528`, `leak_live=[402,802,1202]`；`retained_ok=true`, `flat_live=true`, `slots_reused=true`, `positive_leak_detected=true` | ✅ |
| **AC-03 / V-04** | 全批 001～010 源检查、R2-A 七文件无漏无重复、Vitest 17 项归属台账与 R2-B 依赖边界 | `test_v04_r2a_completeness_no_double_count_and_vitest_ledger` OK（`001`–`010` 全部 `check-source` 通过，7 份唯一 `cosmokit/src/*.ts` 核销，17 项 Vitest 1+2+14=17）；`index.toml` `[r2a_summary]` 与 `[r2b_handoff]` 完整登记 | ✅ |
| **AC-04 / V-05 / T-05** | 纯 Auto 合规、A2R 生成代码与 `6108b366fa` 就地借用核查、`compare 009` 回归抽检、`SD-01` 更新 | `vendor/cosmokit/` 0 处 `use.rs`/`extern "C"`；`generated.rs`（11,911 行）0 处 `extern "C"`/0 处 `VecDeque`，`alloc_container` 直接借用 `&AGE_GLOBAL_*`/`&mut AGE_GLOBAL_*`；`compare 009` PASS（`vitest=2/2`、`first_diff=null`、`engine=a2r`）；`docs/designs/014-native-harness.md:44` 已按 `SD-01` 更新 | ✅ |

---

## 4. 纯 Auto、桶导出与 GC 生命周期代码审计

1. **纯 Auto 与去变通检查**：全量检索 `vendor/cosmokit/` 下所有文件，**0 处 `use.rs`、0 处 `extern "C"`、0 处 `extern fn`**。`tools/dsh/verify.py`（`PLAN_SPECS["010"]`）显式启用 `forbidden_tokens=("use.rs", "extern \"C\"")` 且未绕过任何子模块或拼接源码。
2. **桶导出与验证器严格度（`index.at` + `verify.py:1014-1107`）**：
   - `index.at` 第 6–108 行仅含 `pub use <module>.<symbol>`，覆盖 `array`（7）、`types`（12，含 8 个上游导出 + `is_pred`/`is_array_buffer_like`/`is_array_buffer_source`/`deep_equal_loose`）、`misc`（27，含 10 个上游导出 + 类型/辅助与 6 个堆生命周期观测/回收函数）、`string`（16，含 10 个上游导出 + `PropertyKey`/`prop_*`/`format_property_str`）、`time`（20，含 `Time` 命名空间 + `JsDate`/常量/函数）与 `volatile`（12，含 4 个上游导出 + `Volatile*`/`volatile_*`）。
   - `verify_barrel_reexports` 先剥离 `//` 行注释，拒绝任何 `pub fn/type/const/spec/enum` 本地定义与重复绑定，校验上游 `export * from './<mod>.ts'`、子模块 `dsh.lock` 与 git blob 哈希、子模块 `export` 存在性以及子模块 `.at` 中 `pub` 定义，并强校验 `runtime_count == 40`。
3. **Tracing Mark-and-Sweep GC 与 `6108b366fa` 就地借用（`misc.at:42-190`）**：
   - `alloc_container` 优先从 `_js_free_slots` 弹出可复用槽位 `cid`，写入 `_js_heap.set(cid, obj)` 与 `_js_slot_live.set(cid, true)`；无空闲槽位时追加新槽位。
   - `js_heap_collect(roots)` 从 `roots` 出发通过工作栈迭代遍历可达图：覆盖 `JS_BOX_REF`（解包 `cid`）、`JS_OBJECT`/`JS_ARRAY`/`JS_FROZEN_ARRAY`（直接读 `__cid`）、`JS_FUNC`（`fid == 2` 为 `create_volatile` 的 `[write]` 闭包单元，跟踪 `raw_val.cell.current`）、数组元素槽位、对象 `has_proto -> proto`、`OBJ_ARRAY_BUFFER_VIEW -> backing` 以及未删除非访问器属性 `entry.value`（`define_accessor` 仅存整型 `getter_id`/`setter_id`，无引用泄露）。清扫阶段将未标记的活槽位置 `nil`、标 `false` 并压入 `_js_free_slots`。
   - 对照独立编译产生的 `generated.rs`，`auto-lang` 提交 `6108b366fad296fbda2f4f0c9781e427518f7a48`（`crates/a2x-rust/src/lower_coll.rs` `is_shared_place` / `borrowed_place_temps`）已生效：`_js_heap`、`_js_slot_live`、`_js_free_slots` 均以 `&AGE_GLOBAL_*` / `&mut AGE_GLOBAL_*` 就地操作，彻底消除了此前每轮分配时的 `O(N^2)` 列表克隆。
4. **`Time` 命名空间封装（`time.at:787-839`）**：新增 `pub type Time` 暴露全部 13 个静态方法，转发至同模块实现并共享 `_timezone_offset` 模块全局状态，使多消费者通过 `index.Time` 读写同一偏移。

---

## 5. 发现列表

| ID | 严重度 | 类别 | 说明与位置 | 建议动作 |
|---|---|---|---|---|
| F-1 | S4（非阻塞） | 桶类型重导出完整性 | `vendor/cosmokit/src/misc.at:2044-2091` 已定义 `Never`、`ExtractResult`、`MaybeArray`、`Promisify` 等公开类型，但 `vendor/cosmokit/src/index.at` 与 `upstream/maps/vendor/cosmokit/src/index.toml:401-442` 尚未将这些类型纳入 `pub use` 与 `[[type_exports]]`；而上游 `9c2670d3:vendor/cordis/src/events.ts:1` 实际从 `@deepseek-ai/cosmokit` 导入 `type Promisify` | 非阻塞；当前 R2-A 全部运行与类型探针已覆盖并通过，建议在 R2-B 启动 `vendor/cordis` 移植时于 `index.at` 补充 `pub use misc.Promisify`（及按需补充 `MaybeArray` / `ExtractResult` / `Never`）并同步登记 `index.toml` |
| F-2 | S4（非阻塞） | R2-B 候选依赖表述 | `upstream/maps/vendor/cosmokit/src/index.toml:480` 将 `other_leaf_candidate` 记为 `vendor/logger-console/src/shared.ts`；核查上游 `9c2670d3:vendor/logger-console/src/shared.ts:1-3` 可见其同时导入 `@deepseek-ai/cordis`、`@deepseek-ai/cosmokit` 与 `@deepseek-ai/schemastery`，并非仅依赖 Cosmokit 的直接叶子 | 非阻塞；`next_standalone_leaf`（`vendor/schemastery/src/index.ts`）与 `next_scc_package`（`vendor/cordis/src/*`）准确无误，后续 R2-B/R3 排期时将 `logger-console` 置于 `schemastery` 与 `cordis` 之后即可 |
| F-3 | S4（非阻塞） | 交付前置链接与流程状态 | `docs/designs/014-native-harness.md:44` 已提前写入 `[交付报告](../reports/010-dsh-cosmokit-index.md)` 链接；`docs/plans/010-dsh-cosmokit-index.md:3,9` 仍为 `status: drafting`、`current_step: 0`，`docs/roadmaps/native-harness.md:33` 仍为“草案，待前置” | T-06 合入阶段生成 `docs/reports/010-dsh-cosmokit-index.md`，同步更新路线与计划状态并归档至 `docs/plans/archived/010-dsh-cosmokit-index.md` |

---

## 6. 交接建议

PLAN-010 在 committed baseline `047aa94f8ccd0532c1ed136ad73cd68309f11bc9` 上通过全部 T-05 独立复审项，**`outcome: pass`**（`blocking_findings: 0`）。建议调度进入 **T-06（合入阶段）**：按 `AGENTS.md` 在 worktree 内执行 `wt-guard.ps1`、rebase 到最新 `main` 后再验 `wt-guard.ps1`、快进合回主检出并做落地复验、生成 `docs/reports/010-dsh-cosmokit-index.md`、更新 `docs/roadmaps/native-harness.md` 与 PLAN-010 状态并归档至 `docs/plans/archived/010-dsh-cosmokit-index.md`，随后清理 worktree 与分支。
