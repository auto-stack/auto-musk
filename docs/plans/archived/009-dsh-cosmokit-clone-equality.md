---
plan_id: PLAN-009
status: archived
feature_name: CosmoKit · types.ts 的 clone、deepEqual 与 Volatile 联验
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

# PLAN-009 · types.ts 的 clone、deepEqual 与 Volatile 联验

## 0. 变更摘要

R2-A · 接续 008 的 types.at，完整移植 clone 与 deepEqual。用真实共享对象、属性描述符、二进制和循环图核对引用与比较语义。

## 1. 目标

- AC-01 对象图复制与特殊值处理保持 RC 语义。
- AC-02 严格/宽松比较、Volatile 和稀疏槽双向一致。
- AC-03 原测按名核对，008 及 004 历史结果可复验。

## 2. 架构方案

输入对象图 → 按种类复制及 refs 缓存 → 严格或宽松比较 → 配置变更判定与快照更新。符号、算法分支和行为均以固定 RC 为准。TS 用于对照，产品逻辑使用 Auto。

## 3. 技术栈

Windows x64 首验，Auto 原生 A2R、Node/TypeScript、Python 3.11+。复用 `tools/dsh/verify.py` 的 PlanSpec、check_source、compare 与 `TRACE|` 轨迹，沿用 `upstream/dsh.lock` 和 `upstream/licenses/cosmokit-LICENSE`。记录实际工具链版本、模块清单和编译产物哈希。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [R2-A 路线](../../roadmaps/native-harness.md#r2-a) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/types.ts)

- 基线为 auto-musk `1d6b48c`。调度前置为 003、004、005、007、008。实施前核对前置提交、实际 Auto API 和验证器变化。
- DSH `dsh-v0.2.2-rc.5`，源文件 `vendor/cosmokit/src/types.ts`，Git blob `0aab4420c16776750ae4c5891ec3d6c3a1a8231b`。
- 004 的 volatile.toml 将 scripts/volatile-config.spec.ts:99、133 留给 deepEqual 等后继模块。vendor/loader/src/config/entry.ts:180、186 对整份配置和各引用快照做两层严格比较。vendor/schemastery/src/index.ts:542 克隆 fallback。

用户授权本轮制定计划。后续实施限本仓目标模块、必要的共享值表示、验证入口、测试、锁、映射与文档。按路线串行修改共用文件。通用能力缺口按设计 §4 记录最小源、预期、实测、归属及解除条件，外部仓另行立项。

## 5. 详细设计

1. 扩展 008 同一 types.at、types.toml，保留前段符号和 008 入口。clone 的原子值、Date、RegExp、ArrayBufferLike、视图路径先于缓存。普通对象和数组先登记 refs 再递归。保留原型和 Reflect.ownKeys 下的描述符，访问器仅复制、不得提前求值。

2. 数组使用 forEach 的已存在索引语义，保留中间空洞并对照末尾空洞实际长度。对象和数组共享子图保留别名，自环指向复制件。特殊对象先于缓存处理，同一 Date 出现在两处的结果按 RC 真实身份核对。

3. deepEqual 依次处理严格同一、Volatile 两侧、非严格空值、类型及祖先集合。check 对两侧对称判类。数组按长度逐槽，Date 按毫秒、URL 按规范化 href、RegExp 按源和 flags、缓冲区按长度及字节。普通分支枚举展开后的键并读取两侧值，strict 额外限制原型。保留 finally 删除当前祖先，禁止用全局 visited 判环。

4. 固定 scripts/volatile-config.spec.ts，blob 75d2a5f1f60df22d26f7b74b82c318be31cdb170。复用 004 的 pnpm_filters 与 Vitest 报告。第 133 行原测完整接回；第 99 行在 TS 端用原 Config 跑，Auto 端对照比较器的输入与输出，Schemastery 构造仍待其模块联验。新增 009 归属记录，保留 004 历史报告。

### 落点和证据

- 续写 `vendor/cosmokit/src/types.at`，扩展 `upstream/maps/vendor/cosmokit/src/types.toml`。逐项登记公开与私有符号、分支、测试、消费者及剩余缺口。
- 注册 `PLAN_SPECS["009"]` 和锁条目，绑定源、探针、依赖与许可。新增 `tools/dsh/probes/cosmokit-clone-equality.ts` 和对应的 `cosmokit-clone-equality-types.ts`，分别验证运行时与类型使用。由隔离 RC 真正导入原始模块。
- 新增 `vendor/cosmokit/tests/clone-equality.spec.at` 与 `tests/test_dsh_009_cosmokit_clone_equality.py`。按实际模块登记 extra_auto_modules，消费者必须调用产品函数。变体在独立临时副本运行。

### 规范增量

SD-01 在 `docs/designs/014-native-harness.md` §2.1 的已移植模块记录中，将 types.ts 从前段覆盖更新到全文件实测范围，保留 008、009 两份证据，写明差异与能力缺口（AC-01～03）。交付时在 R2-A 路线本行链接报告、复审和归档计划，另核对下游前置。

## 6. 测试设计

T-02～03 接通以下新编号。命令均在专用工作树根执行，测试依赖、RC 副本和临时产物置于树外。以下为计划验收，尚未执行 Auto 实现。

```powershell
python -B tools/dsh/verify.py check-source 009 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 009 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_009_cosmokit_clone_equality.py
```

- V-01 克隆含自环、两个共享子对象、隐藏键、symbol、getter 和原型的对象。新根不同、内环回指新根、共享关系保留、读 getter 次数为零。另核对 Date、RegExp、同一特殊对象重复出现与切片类型。
- V-02 Array(1) 与 [undefined] 双向严格相等，和 [null] 严格不等；{} 与 {a:undefined} 严格相等。[,1,,] 长 3，克隆后长 2 且首槽为空。复制后写入与原件隔离。
- V-03 两份快照不同的 Volatile 相等；一方为普通值时双向不等。变普通字段触发整配置差异，只变快照须再比较 get()。同一环与自身为真，两个独立同构环为假，共享无环子树可重复比较。覆盖 URL 规范化、正则 flags、Date 和二进制差异。
- V-04 用完整名称分别执行第 99 和 133 行，核对两项均通过及 17 项总数，保持 004 的第 121 行独立回归。verify.py 当前按子串检查 vitest_name_pattern，多项过滤需分别运行或逐个核实名单。以去缓存、全局 visited、strict 忽略空值差异为负控。

- V-05 回归编号 003、004、005、007、008。逐号替换上面的 compare 参数，运行受影响的 test_dsh 单测。要求真实 TS 与 Auto 进程成功、轨迹非空、用例名与数量匹配、first_diff 为空、A2R 派发且旧路径零派发。缺工具、必测跳过、来源不符或变体未被捕获均保留待验。上游原测和新增探针分列。

## 7. 验收标准

- AC-01 对象图复制与特殊值处理保持 RC 语义（V-01、V-02）。
- AC-02 严格/宽松比较、Volatile 和稀疏槽双向一致（V-02、V-03）。
- AC-03 原测按名核对，008 及 004 历史结果可复验（V-04）。
- AC-04 工作负责人完成 V-05、SD-01 和全部用例去向记录。独立复审重放 V-01～05 并比较上游控制流，合入负责人复核落地代码与证据身份。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-009/auto-musk`，分支 `plan-009-dev`。按 T 编号登记任务。Flash 指 DeepSeek Flash，仅在样例和期望冻结后派工。

- [x] T-01 核心负责人，前置 003、004、005、007、008。核验引用缓存、稀疏槽、访问器、日期和 URL 表示与 008 共享映射方式，锁定原测归属。在 §9 写入实测、决策或阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 定型后 Flash，前置 T-01。按 §5 建立映射、锁条目和探针，保存 V-01～04 的原始参照与失败输入（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。补齐 types.at 和分段映射；复用 004 的 Volatile，接通两条指定原测与下游两层比较探针。跑通新编号与 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-04 Flash 执行回归并整理，核心负责人核签，前置 T-03。跑 V-05，补齐 SD-01、来源和首差异证据（owner_stage: work，AC-04）。
- [x] T-05 独立复审，前置 T-04。绑定提交和计划修订，用真实循环图和 getter 计数排除 JSON 往返，核查 Vitest 名称与 Schemastery 尚未移植部分，出具结论（owner_stage: review，AC-01～04）。
- [x] T-06 合入负责人，前置 T-05 通过。按 AGENTS.md 在 rebase 前后执行 guard，快进、落地复验、发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，stage: new，PLAN-009 r1，outcome: pass，next: 确认 PLAN-008 的落地收据后进入 work T-01。已核对冻结版本与源码范围。实施和正式复审待执行。
- 2026-12-14，stage: work (T-01～T-04 完成)，准备提交至 T-05 独立复审：
  - 纯 Auto 完成（未修改 `auto-lang`）：于 `vendor/cosmokit/src/misc.at` 增补 WHATWG `normalize_url_href`、规范 RegExp flags（`dgimsuvy`）、`date_is_nan`/`of_invalid_date`、`has_null_proto`/`get_proto`/`container_id`、`own_keys` 及零求值访问器描述符（`define_accessor` / `define_data_descriptor`）；于 `vendor/cosmokit/src/types.at` 实现 `clone`（特殊类型先于 `refs` 缓存、循环引用/别名保留、稀疏槽与尾空洞、原型/不可枚举/Symbol/零求值访问器拷贝）与 `deep_equal`（`js_strict_equal`、`is_volatile`、`strict` 空值区分、`ancestors` 栈及时移除、`Array`/`Date`/`URL`/`RegExp`/`ArrayBufferLike`/严格原型护栏）。
  - 消费者与原测接回：`clone_equality_consumer.at` 对齐 `vendor/loader/src/config/entry.ts:180,186` 两层比较及 `vendor/schemastery/src/index.ts:542` `clone(fallback)`；`verify.py` 新增 `vitest_name_patterns` 多过滤运行与 `expected_vitest_total_count=17` 校验，并同步为 `PLAN_SPECS["008"]` 补充 `volatile.at` 依赖模块。
  - 实测与回归：`check-source 009` PASS（`manifests=397 vendor=9 symbols=2`），`compare 009` PASS（`vitest=2/2` / 总 17、`type_probe=0`、`auto_cases=4`、`traces=4`、`first_diff=null`），`unittest tests/test_dsh_009_cosmokit_clone_equality.py` 6/6 OK（含 3 项 `V-04` 必测变体）；`003`/`004`/`005`/`007`/`008` `check-source` & `compare` 与 `unittest test_dsh_001` + `test_dsh_008` 15/15 OK。
- 2026-12-14，stage: review (T-05 通过)，`reviewed_commit: d77669a14b310a732523396125ba4e5a83268492`，`outcome: pass`，`blocking_findings: 0`（详参 [复审报告](../../reviews/009-dsh-cosmokit-clone-equality.md)）。
- 2026-12-14，stage: merge (T-06)，发布 [交付报告](../../reports/009-dsh-cosmokit-clone-equality.md)、回标路线 `PLAN-009` 已完成并归档至 `docs/plans/archived/009-dsh-cosmokit-clone-equality.md`。

## 10. 待澄清事项

对象负责人先验证访问器、原型、环与 URL 规范化。遇到运行时能力缺口按设计交接；禁止把 URL 等价简化成字符串相等或为绕开 ObjectCycle 下调运行时保护。
