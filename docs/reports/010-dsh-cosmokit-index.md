# PLAN-010 交付报告 · CosmoKit `index.ts` 包入口、跨模块消费与资源验证

> 2026-12-14。[归档 Plan](../plans/archived/010-dsh-cosmokit-index.md) · [独立复审](../reviews/010-dsh-cosmokit-index.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md) · [符号映射](../../upstream/maps/vendor/cosmokit/src/index.toml)

## 交付范围

- **纯 Auto `pub use` 桶模块入口**：[`vendor/cosmokit/src/index.at`](../../vendor/cosmokit/src/index.at) 仅含 `pub use` 重导出（零自创本地实现，零 `use.rs` / `extern "C"`），六路重导出 `array`、`misc`、`string`、`time`、`types`、`volatile`，精确对齐上游 [`vendor/cosmokit/src/index.ts`](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/index.ts)（blob `b6b7144168ae62cf1242fe051baa4ba35babcaa7`）的全部 **40 个运行时键值** 以及配套 Auto 类型/辅助导出（含 `Time` 命名空间与类型面 `JsVal`、`JsKey`、`Volatile`、`PropertyKey`、`ArrayBufferLike`、`CloneSeen`、`DeepEqualAncestors`、`Dict`、`Awaited`、`Compare` 等；`time.at` 同步增补 `pub type Time` 静态命名空间）。
- **上游 `auto-lang` 就地借用修复（`6108b366fad296fbda2f4f0c9781e427518f7a48`）与 `misc.at` tracing mark-and-sweep GC**：
  - 修复 `D:/autostack/auto-lang` `crates/a2x-rust/src/lower_coll.rs`：新增 `is_shared_place` 与 `place_ref` 对只读 `global_accessor` 的处理路径，并引入 `borrowed_place_temps` 在 `free_stmts`、`err_frees_of` 与 `Stmt::Fail` 清扫计划中跳过就地借用的模块全局 `ExprId`，使全局 `List<T>` / `List<dynamic>` 读取与变更直接借用 `&AGE_GLOBAL_*` / `&mut AGE_GLOBAL_*` 而非每次操作克隆整表（消除 `O(N^2)` 工作预算退化）；新增上游回归测试 `crates/a2x-rust/tests/dsh_010_global_list_inplace.rs` 并合回 `auto-lang/master`（`6108b366fa`），重编 `D:/autostack/auto-man/target/debug/auto.exe`。
  - [`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at)：在保留语义的前提下直接原地操作 `_js_heap`、`_js_slot_live`、`_js_free_slots`，并暴露 `js_heap_collect(roots)` mark-and-sweep 追踪回收器（覆盖 `JS_BOX_REF`、`JS_OBJECT`、原型链、`ArrayBufferView.backing`、数组元素与闭包捕获 `cell.current`）及槽位指标函数（`js_heap_live_count`、`js_heap_total_slots`、`js_heap_reusable_slots`、`js_heap_total_allocs`、`js_heap_total_reclaimed`）。
- **外部消费者工程与验证基建**：
  - [`vendor/cosmokit/tests/consumer_cordis_logger.at`](../../vendor/cosmokit/tests/consumer_cordis_logger.at) 与 [`vendor/cosmokit/tests/consumer_loader_schema.at`](../../vendor/cosmokit/tests/consumer_loader_schema.at)：仅从 `index` 导入并使用跨模块共享状态（`Time.timezone_offset`、`Volatile`、`define_property` 不可枚举属性、`deep_equal`）。
  - [`vendor/cosmokit/tests/index.spec.at`](../../vendor/cosmokit/tests/index.spec.at)、[`tools/dsh/probes/cosmokit-index.ts`](../../tools/dsh/probes/cosmokit-index.ts) 与 [`tools/dsh/probes/cosmokit-index-types.ts`](../../tools/dsh/probes/cosmokit-index-types.ts)：覆盖 4 组行为对照（40 个运行时键值枚举与 API 探针、双外部消费者共享单一模块状态、3 轮 × 1000 瞬态循环对象图 GC 回收与正泄露对照、类型与签名探针）。
  - [`tools/dsh/verify.py`](../../tools/dsh/verify.py)：新增 `verify_barrel_reexports` 实检每个 `[[symbols]]` `kind = "reexport"` 的子模块解析、目标映射及禁止静态伪装，并注册 `PLAN_SPECS["010"]`；同步锁入 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."010"]`）、[`upstream/maps/vendor/cosmokit/src/index.toml`](../../upstream/maps/vendor/cosmokit/src/index.toml)（40 条运行时 `reexport` + `[[type_exports]]` + `[r2a_summary]` + `[r2b_handoff]`）与 [`tests/test_dsh_010_cosmokit_index.py`](../../tests/test_dsh_010_cosmokit_index.py)（5 项单测，含 4 项负例篡改拦截、3 轮 × 1000 GC 生命期检测与 R2-A 无重算核验）。

## R2-A 完整盘点、Vitest 17 项全账与 R2-B 交接

- **R2-A 七个唯一源文件闭环（无双计数）**：`misc.ts`（PLAN-003）、`volatile.ts`（PLAN-004）、`array.ts`（PLAN-005）、`string.ts`（PLAN-006）、`time.ts`（PLAN-007）、`types.ts`（PLAN-008 + PLAN-009 协作同一文件并共享 `types.toml`，只计 1 个源文件）、`index.ts`（PLAN-010）。结合 R1 `packages/util/deque/src/index.ts`（001）与 `packages/util/error/src/index.ts`（002），当前锁定基线 `dsh-v0.2.2-rc.5`（`9c2670d3`）已完成 `001`～`010` 共 9 个唯一上游源文件。
- **`scripts/volatile-config.spec.ts` 全 17 项测试用例归属**：
  - `1` 项（第 121 行 `clone / volatile / deepEqual`）由 PLAN-004 签收并通过 `compare 004` 实测；
  - `2` 项（第 99 行 / 第 133 行稀疏数组与比较路径）由 PLAN-009 签收并通过 `compare 009` 实测；
  - 余下 `14` 项涉及 `@deepseek-ai/schemastery`、`@deepseek-ai/cordis` 与完整 Loader 重载，记入 `r2b_handoff` / `upstream/maps/vendor/cosmokit/src/types.toml`，留待 R2-B/R3 真实上层消费方联验。
- **R2-B 交接边与独立复审 S4 注记**：
  - 下游直接消费边：`@deepseek-ai/schemastery`（含 `vendor/schemastery/src/index.ts`）、`@deepseek-ai/cordis`（`events.ts`、`reflect.ts`、`service.ts`、`scope.ts`、`context.ts` 等）、`vendor/loader`、`vendor/include`、`vendor/logger` 等。
  - 复审 S4 注记（非阻塞）：(1) `misc.at` 已定义的 `Promisify` / `MaybeArray` / `ExtractResult` / `Never` 等纯类型尚未写入 `index.at` 重导出，R2-B 移植 `vendor/cordis/src/events.ts` 时顺带补出；(2) `vendor/logger-console/src/shared.ts` 同时依赖 `@deepseek-ai/cordis` 与 `@deepseek-ai/schemastery`，需与 R2-B 联动而非 Cosmokit 单独驱动。

## 提交记录（`plan-010-dev`）

| 提交 | 内容 |
|---|---|
| `047aa94` | `feat(cosmokit): implement PLAN-010 barrel index, consumers, and GC verification`（14 files, +1981/-18：`index.at`、`misc.at`、`time.at`、consumers + `index.spec.at`、TS 运行与类型探针、`index.toml`、`dsh.lock`、`verify.py`、`test_dsh_010_cosmokit_index.py`、`SD-01` 与 Plan 状态） |
| 后续文档提交 | `T-05` 独立复审（`docs/reviews/010-dsh-cosmokit-index.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/010-dsh-cosmokit-index.md` |
| 上游 `auto-lang` | `6108b366fad296fbda2f4f0c9781e427518f7a48` `fix(a2x-rust): borrow module-global lists in place without cloning` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 桶入口 40 导出与来源核验 | 达成 | `verify_barrel_reexports` + `check-source 010`（`symbols=41`，含 40 个 `reexport` + `Time` 命名空间），4 项桶篡改/错误 `--commit HEAD` 负例均被拦截 |
| AC-02 共享状态与长进程回收 | 达成 | `consumer_cordis_logger.at` + `consumer_loader_schema.at` 共享同一偏移与 `Volatile`；3 轮 × 1000 瞬态对象图实测 `baseline_live=7`、`live_rounds=[7,7,7]`、`slots=[1034,5007,5007,5007]`、`reusable=[5000,5000,5000]`、`reclaimed=[5000,5000,5000]`、`total_allocs=17534`、`total_reclaimed=17528`，正泄露对照 `leak_live=[402,802,1202]` |
| AC-03 R2-A 全盘点与 Vitest 账目 | 达成 | `test_v04_r2a_completeness_no_double_count_and_vitest_ledger` 通过；`001`–`010` 锁与映射闭环且未重复计算 `types.ts`；17 项 Vitest 去向清晰 |
| AC-04 `V-05` 全回归、`SD-01` 与独立复审 | 达成 | `compare 001`～`010` 全 PASS；`unittest discover -s tests -p "test_dsh_*.py" -v` 72/72 OK；`T-05` 独立复审（`reviewed_commit: 047aa94f8ccd0532c1ed136ad73cd68309f11bc9`）`outcome: pass`，`blocking_findings: 0`；主干 `--ff-only` 落地复验通过 |

## 实测命令

1. `$env:RUST_MIN_STACK = "16777216"; cargo test --manifest-path D:/autostack/auto-lang/Cargo.toml -p ace-a2x-rust` -> `test result: ok`（含 `dsh_010_global_list_inplace` 1/1 OK）
2. `python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness` -> `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41`
3. `python -B tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness` -> `compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4`（`first_diff=null`、`exits.type_probe=0`、`exits.ts_driver=0`、`proof.engine="a2r"`、`a2r_dispatches=1`、`legacy_dispatches=0`）
4. `python -B -m unittest -v tests/test_dsh_010_cosmokit_index.py` -> `Ran 5 tests ... OK`
5. `python -B tools/dsh/verify.py compare 001` .. `009` + `python -B -m unittest discover -s tests -p "test_dsh_*.py" -v` -> 全部 PASS（`compare 001`~`009` 零差异；`unittest discover` `Ran 72 tests in 2364.411s — OK`）
6. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-010/auto-musk` -> `wt-guard: clean`
