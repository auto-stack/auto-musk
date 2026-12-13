---
plan_id: PLAN-010
status: archived
feature_name: CosmoKit · CosmoKit 包入口、跨模块消费与资源验证
author: [Codex]
created_at: 2026-12-13
updated_at: 2026-12-14
plan_revision: 1
current_step: 6
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-010 · CosmoKit 包入口、跨模块消费与资源验证

## 0. 变更摘要

R2-A · 将六个实际模块组合为原生 CosmoKit 包入口，证明调用者只通过入口即可使用对应能力，并为下批 Schemastery 与 Cordis 找到可验证的依赖边界。

## 1. 目标

- AC-01 逐项校验命名空间、运行时导出及真实来源。
- AC-02 消费包共享状态，长进程无持续的不可达对象积累。
- AC-03 全批回归与原测归属可追踪，后续依赖明确。

## 2. 架构方案

六个源模块 → 同一 index 导出 → 独立调用者 → 配置、日志与事件场景 → 引用释放与回归报告。符号、算法分支和行为均以固定 RC 为准。TS 用于对照，产品逻辑使用 Auto。

## 3. 技术栈

Windows x64 首验，Auto 原生 A2R、Node/TypeScript、Python 3.11+。复用 `tools/dsh/verify.py` 的 PlanSpec、check_source、compare 与 `TRACE|` 轨迹，沿用 `upstream/dsh.lock` 和 `upstream/licenses/cosmokit-LICENSE`。记录实际工具链版本、模块清单和编译产物哈希。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [R2-A 路线](../../roadmaps/native-harness.md#r2-a) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/index.ts)

- 基线为 auto-musk `1d6b48c`。调度前置为 003～009 全部交付。实施前核对前置提交、实际 Auto API 和验证器变化。
- DSH `dsh-v0.2.2-rc.5`，源文件 `vendor/cosmokit/src/index.ts`，Git blob `b6b7144168ae62cf1242fe051baa4ba35babcaa7`。
- index.ts 只按序重导出 array、types、misc、string、time、volatile。RC 的 @deepseek-ai/cosmokit 为 1.9.0。当前验证器按单文件搜索符号；misc.at 的 _js_heap 经 alloc_container 追加容器，尚须测量长进程中已不可达对象的保留情况。004 使用内部动态容器支持环。

用户授权本轮制定计划。后续实施限本仓目标模块、必要的共享值表示、验证入口、测试、锁、映射与文档。按路线串行修改共用文件。通用能力缺口按设计 §4 记录最小源、预期、实测、归属及解除条件，外部仓另行立项。

## 5. 详细设计

1. 新增 index.at。逐项记录 RC 的运行时名称和 TS 类型，包含命名空间、别名及同名类型/值。以 TS 编译器导出表与 Object.keys(module).sort() 对照。Auto 对应消费者只导入包入口，编译验证全部映射，内部 JsVal、堆索引与测试辅助符号不得冒充上游公开符号。

2. 扩展 verify_symbol_presence 对纯重导出文件的检查。沿源边解析真实绑定并核对最终定义、别名和来源哈希，拒绝缺失、错绑和遮蔽。为入口测试构建一个消费包，禁止用拼接源码或直接导入子文件代替重导出。

3. 核对 vendor/cordis/src/logger.ts 的 hyphenate、events.ts 的 defineProperty 与类型、vendor/logger-console/src/shared.ts 的 Time、vendor/schemastery/src/index.ts 的 Binary 和 clone、vendor/loader/src/config/entry.ts 的 deepEqual 与 updateVolatile。按真实调用顺序做独立消费者，明确区分调用片段与整包运行。

4. 同进程预热后重复构造和释放含数组、自环、快照与克隆的配置图。通过测试构建记录分配量、存活容器、可复用槽和进程工作集，跨轮保留少量活引用作对照。若固定活跃集仍逐轮保留不可达对象，先处理生命周期缺口，禁止清空仍被其他消费者引用的全局堆或用进程重启掩盖增长。

5. 汇总七个源文件与全部测试去向。按源 import、类型、配置与外部依赖检查 vendor/schemastery、vendor/cordis，列出下一批可执行入口及强连通分量。将 004 的 17 项按名称核销，标出 009 部分覆盖、Schemastery 与 settings/redact 的待验责任；本片不提前实现它们。

### 落点和证据

- 新增 `vendor/cosmokit/src/index.at`，建立 `upstream/maps/vendor/cosmokit/src/index.toml`。逐项登记公开与私有符号、分支、测试、消费者及剩余缺口。
- 注册 `PLAN_SPECS["010"]` 和锁条目，绑定源、探针、依赖与许可。新增 `tools/dsh/probes/cosmokit-index.ts` 和对应的 `cosmokit-index-types.ts`，分别验证运行时与类型使用。由隔离 RC 真正导入原始模块。
- 新增 `vendor/cosmokit/tests/index.spec.at` 与 `tests/test_dsh_010_cosmokit_index.py`。按实际模块登记 extra_auto_modules，消费者必须调用产品函数。变体在独立临时副本运行。

### 规范增量

SD-01 在 `docs/designs/014-native-harness.md` §2.1 的已移植模块记录中，将 index.ts 从待移植更新为本片实际覆盖范围，写明差异与能力缺口（AC-01～03）。交付时在 R2-A 路线本行链接报告、复审和归档计划，另核对下游前置。

## 6. 测试设计

T-02～03 接通以下新编号。命令均在专用工作树根执行，测试依赖、RC 副本和临时产物置于树外。以下为计划验收，尚未执行 Auto 实现。

```powershell
python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_010_cosmokit_index.py
```

- V-01 RC 包根实际枚举 40 个运行时名称。比较完整集合和映射，另测类型导出与负例。删除一种 export *、把 hyphenate 指到错误函数、只留下名称注释都必须失败。
- V-02 独立消费程序从 index 取数组、类型、字符串、Time 和对象 API。另一消费者读取同一偏移与 Volatile，验证共享符号、引用身份、隐藏属性、动态更新与错误路径。消费者不得看到两份模块状态。
- V-03 预热后至少三轮，每轮 1000 个相同形状对象图。记录每轮释放后的活跃计数和工作集，留存引用值与身份不变。用故意保留每轮对象的正对照证明观测有效。按实际所有权区分可复用容量和仍持有对象，不能只测 RSS。
- V-04 完整回放 001～010。检查锁和映射没有漏文件、重复计算同一 types.ts、把跳过的用例计入通过。输出含真实路径的依赖表和下一批入口。分别记录历史、增量和仍待上层验证的测试。

- V-05 回归编号 001、002、003、004、005、006、007、008、009。逐号替换上面的 compare 参数，运行受影响的 test_dsh 单测。另以 `python -B -m unittest discover -s tests -p "test_dsh_*.py"` 运行全部 DSH 测试。要求真实 TS 与 Auto 进程成功、轨迹非空、用例名与数量匹配、first_diff 为空、A2R 派发且旧路径零派发。缺工具、必测跳过、来源不符或变体未被捕获均保留待验。上游原测和新增探针分列。

## 7. 验收标准

- AC-01 逐项校验命名空间、运行时导出及真实来源（V-01）。
- AC-02 消费包共享状态，长进程无持续的不可达对象积累（V-02、V-03）。
- AC-03 全批回归与原测归属可追踪，后续依赖明确（V-03、V-04）。
- AC-04 工作负责人完成 V-05、SD-01 和全部用例去向记录。独立复审重放 V-01～05 并比较上游控制流，合入负责人复核落地代码与证据身份。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-010/auto-musk`，分支 `plan-010-dev`。按 T 编号登记任务。Flash 指 DeepSeek Flash，仅在样例和期望冻结后派工。

- [x] T-01 核心负责人，前置 003～009 全部交付。核验Auto 包级重导出与外部消费工程、类型和值两个命名空间，以及可观测的对象生命周期。在 §9 写入实测、决策或阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 定型后 Flash，前置 T-01。按 §5 建立映射、锁条目和探针，保存 V-01～04 的原始参照与失败输入（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现 index.at 和真实导出检查，接入消费包与长进程分配探针，验证模块状态只初始化一次。跑通新编号与 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-04 Flash 执行回归并整理，核心负责人核签，前置 T-03。跑 V-05，补齐 SD-01、来源和首差异证据（owner_stage: work，AC-04）。
- [x] T-05 独立复审，前置 T-04。绑定提交和计划修订，从全新消费包复现 40 个导出和活引用对照，核对覆盖账与未移植上层边界，出具结论（owner_stage: review，AC-01～04）。
- [x] T-06 合入负责人，前置 T-05 通过。按 AGENTS.md 在 rebase 前后执行 guard，快进、落地复验、发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，stage: new，PLAN-010 r1，outcome: pass，next: 确认 PLAN-009 的落地收据后进入 work T-01。已核对冻结版本与源码范围。实施和正式复审待执行。
- 2026-12-13，stage: work（T-01～T-04），实现 pure Auto `pub use` 桶模块 [`vendor/cosmokit/src/index.at`](../../../vendor/cosmokit/src/index.at)（全 40 个运行时导出 + 配套类型/辅助）、双独立索引消费模块 [`consumer_cordis_logger.at`](../../../vendor/cosmokit/tests/consumer_cordis_logger.at) 与 [`consumer_loader_schema.at`](../../../vendor/cosmokit/tests/consumer_loader_schema.at)、[`misc.at`](../../../vendor/cosmokit/src/misc.at) tracing mark-and-sweep (`js_heap_collect` / 槽位复用) 与 [`time.at`](../../../vendor/cosmokit/src/time.at) `pub type Time` 命名空间；于上游 `auto-lang` (`6108b366fad296fbda2f4f0c9781e427518f7a48`) 修复 `lower_coll.rs` 模块全局 `List` 就地借用，消除 `_js_heap` 操作的 `O(N^2)` 克隆。实测：`check-source 010` PASS（`manifests=397 vendor=9 symbols=41`）；`compare 010` PASS（`auto_cases=4 traces=4 bin_sha256=b2a3b9bea37b6457`）；`unittest -v tests/test_dsh_010_cosmokit_index.py` 5/5 OK（含 3x1000 GC 稳态槽位 `[1034, 5007, 5007, 5007]` + 正泄露对照 + 负例桶篡改拦截）；`V-05` `compare 001`～`009` 全绿，且 `unittest discover -s tests -p "test_dsh_*.py" -v` 72/72 OK；已更新 `SD-01`（`docs/designs/014-native-harness.md`）。待进入 `T-05` 独立复审。
- 2026-12-14，stage: review（T-05），reviewed_commit: `047aa94f8ccd0532c1ed136ad73cd68309f11bc9`，outcome: pass，blocking_findings: 0（[复审报告](../../reviews/010-dsh-cosmokit-index.md)；3 项 S4 非阻塞注记留 R2-B）。独立复验 `check-source 010`、`compare 010`（`traces=4`、`first_diff=null`）、`unittest tests/test_dsh_010_cosmokit_index.py`（5/5 OK，`live_rounds=[7,7,7]`、`slots=[1034,5007,5007,5007]`、`leak_live=[402,802,1202]`）与 `compare 009`（`vitest=2/2` of 17、`traces=4`）全通过。
- 2026-12-14，stage: merge（T-06），已写入[交付报告](../../reports/010-dsh-cosmokit-index.md)、更新[移植路线](../../roadmaps/native-harness.md)标记 PLAN-010 与 R2-A 完成、归档本计划并经 `wt-guard` + `rebase main` + `--ff-only` 合入主干。

## 10. 待澄清事项

包与运行时负责人定型跨模块身份及生命周期观测。若工具链缺少可用重导出或完整回收能力，给出入口级最小复现、实际增长与上游处理路径。该问题闭合前保留 R2-A 待验。
