---
plan_id: PLAN-005
status: completed
feature_name: CosmoKit · 数组集合、稀疏槽与原地删除
author: [Codex]
created_at: 2026-12-13
updated_at: 2026-12-13
plan_revision: 1
current_step: 6
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-005 · 数组集合、稀疏槽与原地删除

## 0. 变更摘要

R2-A · 用第一个带运行时 import 的 CosmoKit 文件验证原生集合、相等性与引用共享，并使验证驱动能接纳后续带依赖的模块。

## 1. 目标

- AC-01 全部七个导出有类型、分支和顺序证据。
- AC-02 稀疏槽、相等性与原地修改符合 RC。
- AC-03 既有入口和四份 R1 证据可重跑，错误注册被拒绝。

## 2. 架构方案

JS 值与数组槽 → 成员判断、保序过滤或集合去重 → 返回新数组或原地 splice → 经别名观察。符号、算法分支和行为均以固定 RC 为准。TS 用于对照，产品逻辑使用 Auto。

## 3. 技术栈

Windows x64 首验，Auto 原生 A2R、Node/TypeScript、Python 3.11+。复用 `tools/dsh/verify.py` 的 PlanSpec、check_source、compare 与 `TRACE|` 轨迹，沿用 `upstream/dsh.lock` 和 `upstream/licenses/cosmokit-LICENSE`。记录实际工具链版本、模块清单和编译产物哈希。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [R2-A 路线](../../roadmaps/native-harness.md#r2-a) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/array.ts)

- 基线为 auto-musk `1d6b48c`。调度前置为 003、004 已落地。实施前核对前置提交、实际 Auto API 和验证器变化。
- DSH `dsh-v0.2.2-rc.5`，源文件 `vendor/cosmokit/src/array.ts`，Git blob `18ed5e407fe6932b2ca9eb2267d63deffca3a8cf`。
- array.ts 只从 ./misc.ts 取 isNullable。003 的 misc.at 已提供 is_nullable、make_array_from_nullable、JsVal.arr_get/arr_set，数组使用 len 和按槽键装箱的 items。当前 JS_INT 不能单独描述 NaN 与负零。tests/test_dsh_001_deque.py:43 将清单键固定为 001～004，verify.py 的 compare 也显式枚举两个 CosmoKit driver_kind。

用户授权本轮制定计划。后续实施限本仓目标模块、必要的共享值表示、验证入口、测试、锁、映射与文档。按路线串行修改共用文件。通用能力缺口按设计 §4 记录最小源、预期、实测、归属及解除条件，外部仓另行立项。

## 5. 详细设计

1. 对应 contain、intersection、difference、union、deduplicate、remove、makeArray。保留 every/includes、filter/includes、Set 迭代、indexOf/splice 各自分支和原有复杂度。intersection 与 difference 跟随左数组顺序并保留重复值，union 先左后右，Set 的首次插入次序可观察。

2. 区分 SameValueZero 与严格相等、值的类型和对象身份。every、filter、indexOf 跳过空槽，includes、展开与迭代按 undefined 读取空槽。remove 只删除首个命中，移动剩余槽时维持空洞，更新长度并清理尾槽。空引用按上游可选链处理。

3. makeArray 收到数组时返回原引用，null/undefined 返回新空数组，其余单值包装一次。核对 misc.at 旧助手的调用方，复用同一实现并保留 003 调用入口。按实际需求扩展 JsVal 的数字、槽存在性及删除操作，覆盖 004 冻结数组的拒写路径。

4. 在既有 PLAN_SPECS 注册 005，复用 probe_rel、extra_auto_modules 和许可检查。让 compare 按登记的探针选择 TS 执行方式。保留 lock 的 leaves 键作兼容标识，依据 scan_ts_imports 验证 005 到 misc 的实际边，禁止从键名推断零依赖。把 001 枚举断言改成 R1 必备集合加已登记清单一致性，并保留 397/9、篡改和缺项负控。

### 落点和证据

- 新增 `vendor/cosmokit/src/array.at`，建立 `upstream/maps/vendor/cosmokit/src/array.toml`。逐项登记公开与私有符号、分支、测试、消费者及剩余缺口。
- 注册 `PLAN_SPECS["005"]` 和锁条目，绑定源、探针、依赖与许可。新增 `tools/dsh/probes/cosmokit-array.ts` 和对应的 `cosmokit-array-types.ts`，分别验证运行时与类型使用。由隔离 RC 真正导入原始模块。
- 新增 `vendor/cosmokit/tests/array.spec.at` 与 `tests/test_dsh_005_cosmokit_array.py`。按实际模块登记 extra_auto_modules，消费者必须调用产品函数。变体在独立临时副本运行。

### 规范增量

SD-01 在 `docs/designs/014-native-harness.md` §2.1 的已移植模块记录中，将 array.ts 从待移植更新为本片实际覆盖范围，写明差异与能力缺口（AC-01～03）。交付时在 R2-A 路线本行链接报告、复审和归档计划，另核对下游前置。

## 6. 测试设计

T-02～03 接通以下新编号。命令均在专用工作树根执行，测试依赖、RC 副本和临时产物置于树外。以下为计划验收，尚未执行 Auto 实现。

```powershell
python -B tools/dsh/verify.py check-source 005 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 005 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_005_cosmokit_array.py
```

- V-01 对照左 [3,1,1,2]、右 [1,3] 的包含、交、差、并和去重，逐项期望 true、[3,1,1]、[2]、[3,1,2]、[3,1,2]。再测空左右、同值不同引用、同一对象两次出现。
- V-02 令 a=[NaN,1,1]，contain(a,[NaN]) 为 true，remove(a,NaN) 为 false。union([-0],[0]) 产生正零。再测 1 与字符串 1、false 与 0。用专用标签保留 NaN、±0、undefined 和空槽，不能直接交给 JSON 数组隐式转换。
- V-03 比较 Array(1) 与 [undefined] 的 includes、indexOf、filter、展开和删除。remove([,],undefined) 为 false。通过另一引用观察首个重复元素删除、空槽位置、长度和尾部释放，冻结数组删除命中须能观察原错误。
- V-04 makeArray 传数组、0、false、空串、null、undefined。验证返回身份和两次空数组互不共享。用删除全部重复项、用 indexOf 代替 includes、把 lock 中 misc 来源改错三个变体证明检查有效。

- V-05 回归编号 001、002、003、004。逐号替换上面的 compare 参数，运行受影响的 test_dsh 单测。要求真实 TS 与 Auto 进程成功、轨迹非空、用例名与数量匹配、first_diff 为空、A2R 派发且旧路径零派发。缺工具、必测跳过、来源不符或变体未被捕获均保留待验。上游原测和新增探针分列。

## 7. 验收标准

- AC-01 全部七个导出有类型、分支和顺序证据（V-01、V-02）。
- AC-02 稀疏槽、相等性与原地修改符合 RC（V-02、V-03）。
- AC-03 既有入口和四份 R1 证据可重跑，错误注册被拒绝（V-04）。
- AC-04 工作负责人完成 V-05、SD-01 和全部用例去向记录。独立复审重放 V-01～05 并比较上游控制流，合入负责人复核落地代码与证据身份。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-005/auto-musk`，分支 `plan-005-dev`。按 T 编号登记任务。Flash 指 DeepSeek Flash，仅在样例和期望冻结后派工。

- [x] T-01 核心负责人，前置 003、004 已落地。核验泛型可变列表、共享引用、NaN/负零和空槽表达。锁定修改 JsVal 的最小范围及非叶子校验方式。在 §9 写入实测、决策或阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 定型后 Flash，前置 T-01。按 §5 建立映射、锁条目和探针，保存 V-01～04 的原始参照与失败输入（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现七个函数与必要的 misc.at 增量，接通按探针派发的 compare 和 001 注册表断言。跑通新编号与 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-04 Flash 执行回归并整理，核心负责人核签，前置 T-03。跑 V-05，补齐 SD-01、来源和首差异证据（owner_stage: work，AC-04）。
- [x] T-05 独立复审，前置 T-04。绑定提交和计划修订，用稀疏数组与对象别名击穿仅逐值比较的实现，核对旧 001 断言仍能拦截丢失项，出具结论（owner_stage: review，AC-01～04）。
- [x] T-06 合入负责人，前置 T-05 通过。按 AGENTS.md 在 rebase 前后执行 guard，快进、落地复验、发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，stage: new，PLAN-005 r1，outcome: pass，next: work T-01。已核对冻结版本与源码范围。实施和正式复审待执行。
- 2026-12-13，stage: work (T-01～T-04)，PLAN-005 r1，outcome: pass，next: 提交 `plan-005-dev` 后进入 `T-05` 独立复审。核定 `JsVal` 最小增量（`JS_NAN`、`JS_NEG_ZERO`、`JS_HOLE`、`of_sparse_array`、`arr_has_slot`/`arr_delete_slot`/`arr_splice_remove_one`/`share`、`js_same_value_zero`/`js_strict_equal`）与非叶子依赖校验（`expected_static_imports` / `depends_on`）；因 `union` 为 Auto 保留字映射为 `array_union`；完成 `vendor/cosmokit/src/array.at`、`vendor/cosmokit/tests/{array.spec.at,array_consumer.at}`、`tools/dsh/probes/{cosmokit-array.ts,cosmokit-array-types.ts}`、`tools/dsh/verify.py` 扩展、`tests/test_dsh_001_deque.py`、`tests/test_dsh_005_cosmokit_array.py` 及 `SD-01` 更新。
- 2026-12-13，stage: review (T-05)，PLAN-005 r1，reviewed_commit: `b114df74015a730270e723a399183e5216308a39`，outcome: pass，blocking_findings: 0，详参 `docs/reviews/005-dsh-cosmokit-array.md`。独立重放 `check-source 005`、`compare 005 --keep-rc`（`traces=6`, `first_diff=null`）、`test_dsh_005_cosmokit_array.py`（7/7 OK）、`test_dsh_001_deque.py`（8/8 OK，含缺 R1 项负验）、`compare 004`/`003`/`002` 与独立稀疏槽+同形对象别名探针，均通过。
- 2026-12-13，stage: merge (T-06)，PLAN-005 r1，outcome: pass，发布交付报告 `docs/reports/005-dsh-cosmokit-array.md`，回标 `docs/roadmaps/native-harness.md`，归档 Plan 至 `docs/plans/archived/005-dsh-cosmokit-array.md` 并执行受保护 rebase + `--ff-only` 合入与清理。

## 10. 待澄清事项

容器负责人先验证 Auto 列表、集合与浮点相等实现。若标准库不能表达稳定集合次序或同引用删除，提交通用最小复现。JS 的比较规则留在 CosmoKit。
