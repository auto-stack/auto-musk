# PLAN-004 交付报告 · CosmoKit Volatile 配置快照与引用更新

> 2026-12-13。[归档 Plan](../plans/archived/004-dsh-cosmokit-volatile.md) · [独立复审](../reviews/004-dsh-cosmokit-volatile.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md) · [符号映射](../../upstream/maps/vendor/cosmokit/src/volatile.toml)

## 交付范围

- **纯 Auto 原生模块**：[`vendor/cosmokit/src/volatile.at`](../../vendor/cosmokit/src/volatile.at)（277 行）与向后兼容扩展后的 [`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at)（1200 行），全程 **零手写 Rust/FFI 代码**（无 `use.rs` / `extern "C"`），完整实现：
  - `write` 私有协议键（`Symbol.for('cosmokit.volatile.write')` via `JsSymbol.for_key`）、`VolatileSnapshot<T>`（`#[readonly] pub value T` 编译期只读包装）、`VolatileView` / `Volatile<T>` 只读引用接口与内部 `WritableVolatile` / `WritableVolatileBox` 写入分离；
  - `snapshot`（`snapshot_inner`）：递归深拷贝并冻结（`freeze()`）普通对象、无原型对象与数组（`JS_FROZEN_ARRAY`），保留标量/`null`/`undefined`/`false`/`0`，采用当前祖先链（`clone_dyn_list_plus`）探测环并允许合法兄弟共享 DAG 子树；按精确 ES/TS `TypeError` 消息拒绝函数、对象/数组环及 `Date`/自定义原型对象；保持原输入仍可写；
  - `create_volatile` / `create_volatile_typed<T>`、`is_volatile`（只认共享符号键，拒绝伪造同名字符串键 `'cosmokit.volatile.write'`、标量、`null`、`undefined`）；
  - `volatile_entries`：遇到 `Volatile` 引用即停止并返回字符串键路径与同一引用（根路径为 `[]`），按可枚举键序与数组字符串索引遍历，跳过不透明对象与当前祖先环而不抛错，允许同一共享容器在不同路径下重复出现；
  - `update_volatile(target, source)`：从已验证 `source` 读取快照并原地提交至 `target` 的 `[write]` 槽位，保持 `target` 引用身份、旧快照持续有效、且后续对 `source` 的更新与失败候选均不污染 `target`。
- **容器堆装箱与语言运行契约兼容（`misc.at`）**：
  - `auto-lang` 运行时对 `A2xObject` 强制执行防泄环的 `ObjectCycle` 守卫；为在 **不弱化语言安全守卫且零改动编译器** 的前提下原生支持 JS 自环配置图（如 `config.self = config`、`cyc.self = cyc`、`arr.push(arr)`），在 `misc.at` 复用已验证的 `List<dynamic>` 模块静态堆 `_js_heap`（`box_js_val` / `unbox_js_val`，`JS_BOX_REF`）与 `JS_FROZEN_ARRAY`，既保持 `Rc` 同一性（`same_ref` / `tag_of`）又完全兼容 `PLAN-003` 原有用例。
- **跨模块重导出与 TS/Auto 对照探针**：
  - `vendor/cosmokit/tests/volatile_consumer.at`（50 行）：`pub use volatile.*` 全量重导出，并提供另一模块副本经 `JsSymbol.for_key('cosmokit.volatile.write')` 构造外部引用的 `make_foreign_volatile` 及遵循 `vendor/loader/src/config/entry.ts` 先验证后提交契约的 `commit_validated_candidate`。
  - `vendor/cosmokit/tests/volatile.spec.at`（407 行）：5 组用例（8 步 `TRACE|{...}` 事件流），逐项覆盖 `V-01`～`V-03`。
  - `tools/dsh/probes/cosmokit-volatile-types.ts`（`tsc --noEmit --strict` 正反类型校验）与 `tools/dsh/probes/cosmokit-volatile.ts`（直接运行未改动 RC `vendor/cosmokit/src/volatile.ts`）。
- **冻结锁、全量原测归属与验证器**：
  - `upstream/dsh.lock`（`[leaves."004"]` 补充 `package_json`、`license_path`、`probe`、`target_test`、`map`）与 `upstream/maps/vendor/cosmokit/src/volatile.toml`（9 项符号、4 条分支、13 处上游消费方、5 项探针对应，以及 `scripts/volatile-config.spec.ts` 全部 **17 条 Vitest 断言** 的逐条覆盖或 R2 归属）。
  - `tools/dsh/verify.py`：扩展 `vitest_name_pattern`（`-t` 过滤运行第 121 行叶用例并记录 `vitest_total_count=17` / `vitest_pending_count=16`）、双支持 `test_blob` + `probe`、注册 `"004"` 方案；`tests/test_dsh_004_cosmokit_volatile.py` 8 项自动化测试（含 `V-01` 来源/错提交/篡改/删符号、`VolatileSnapshot` 编译期只读正反例、`compare 004` 与 `V-04` 3 项变体负控）。
- **设计同步与路线收尾**：更新 `docs/designs/014-native-harness.md` §2.1（`SD-01`）及 `docs/roadmaps/native-harness.md`（R1 第 4 行标记完成）。

## 工具链与上游状态

- 本片 **未改动 `D:/autostack/auto-lang`**（`auto-lang` 主干仍保持 PLAN-003 后的 `0cb8d64222`，全部能力均由纯 Auto 在 `auto-musk` 内实现）。
- 编译工具链：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`AUTO_ACE_RUST=ace`，`a2r_dispatches = 1, legacy_dispatches = 0`），`rustc 1.98.0 (88d9e12ae 2026-08-18)`，`node v25.2.1`，`pnpm 11.6.0`。

## 提交记录（`plan-004-dev`）

| 提交 | 内容 |
|---|---|
| `6418ca0` | 实现纯 Auto `volatile.at`、`misc.at` 容器堆无环装箱、`volatile_consumer.at`、`volatile.spec.at`、`dsh.lock` / `volatile.toml`（含 17 条原测去向）、TS 类型与运行探针、`verify.py`（支持 001–004）、`tests/test_dsh_004_cosmokit_volatile.py`、`SD-01` 与 Plan 进度（12 files, +1767/-27） |
| 后续文档提交 | `T-05` 独立复审报告（`docs/reviews/004-dsh-cosmokit-volatile.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/004-dsh-cosmokit-volatile.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 共享引用路径和枚举顺序一致 | 达成 | `compare 004` 在隔离 RC 运行 `vitest -t "enumerates references through shared config containers"`（`1/1` passed，同文件其余 16 条集成断言登记于 `volatile.toml` 待 R2），并以 5 组用例 8 步轨迹验证 `['list','0','live']`、`['list','1','live']`、同引用、跳过 `config.self` 环与根路径 `[]` |
| AC-02 快照、拒绝路径与跨模块协议 | 达成 | `snapshot` 深拷贝及对象/数组冻结、`false`/`0`/`undefined` 保真、原输入可写、兄弟共享 DAG 合法、6 类无效输入精确 `TypeError` 消息均逐一与 TS 相等（`first_diff=null`）；`tsc` 类型探针、`VolatileSnapshot<int>` `source.immutable-field`、跨模块 `make_foreign_volatile` 与伪字符串键拒绝全过 |
| AC-03 更新保持身份、防污染与变体捕获 | 达成 | `update_volatile` 保持 `target` 引用身份、旧快照不变、两次 `get()` 快照同引用、源后续更新隔离、失败候选不污染目标；`V-04` 3 项变体（全局 visited、替换目标、浅拷贝无冻结）在隔离副本均被捕获 |
| AC-04 独立复审、原测归属核对与线性落地 | 达成 | 独立复审 `T-05`（`reviewed_commit: 6418ca098c864c687dd59434380f5da27c55beb5`）`outcome: pass`，0 阻塞项；独立探针验证多轮提交 `v1->v2->v3`、共享+环组合与编译负例；rebase + `wt-guard` + `--ff-only` 落地主干后重跑 `004`、`003`、`002`、`001` 全量通过 |

## 实测命令

独立复审（`6418ca0`）及主干落地（`main`）均完整运行以下检查并全部通过：

1. `python -B tools/dsh/verify.py check-source 004 --repo D:/github/deepseek-harness` -> `check-source PASS plan=004 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9`
2. `python -B tools/dsh/verify.py compare 004 --repo D:/github/deepseek-harness` -> `compare PASS plan=004 vitest=1/1 auto_cases=5 traces=8`（`vitest_total_count=17`、`vitest_pending_count=16`、`exits.type_probe=0`、`a2r` 单派发、`legacy_dispatches=0`、`first_diff=null`）
3. `python -B -m unittest -v tests/test_dsh_004_cosmokit_volatile.py` -> `Ran 8 tests ... OK`
4. `python -B tools/dsh/verify.py compare 003 --repo D:/github/deepseek-harness` -> `compare PASS plan=003 vitest=skip(probe) auto_cases=5 traces=25`（`PLAN-003` 零回归）
5. `python -B tools/dsh/verify.py compare 002 --repo D:/github/deepseek-harness` -> `compare PASS plan=002 vitest=2/2 auto_cases=5 traces=16`（`PLAN-002` 零回归）
6. `python -B tools/dsh/verify.py compare 001 --repo D:/github/deepseek-harness` -> `compare PASS plan=001 vitest=7/7 auto_cases=8 traces=79`（`PLAN-001` 零回归）
7. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-004/auto-musk` -> `wt-guard: clean`
