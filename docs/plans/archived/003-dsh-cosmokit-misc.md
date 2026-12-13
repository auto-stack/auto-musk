---
plan_id: PLAN-003
status: completed
feature_name: CosmoKit 基础类型、对象操作与隐藏属性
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

# PLAN-003 · CosmoKit 基础类型、对象操作与隐藏属性

## 0. 变更摘要

新一代 R1，前置为PLAN-001 的驱动（默认在 002 后排期）。移植 misc.ts 的全部导出，验证 Auto 对键类型、泛型回调、缺失值和隐藏属性的表达能力，为 Cordis 运行基础提供可复用模块。

## 1. 目标

- 七个类型工具和全部运行时导出均有映射及证据（AC-01）。
- 空值、枚举、回调次序与上游原函数一致（AC-02）。
- 浅复制、隐藏属性、引用身份和变体负控通过（AC-03）。

## 2. 架构方案

原始键及值 → 枚举与回调 → 新对象或就地定义属性 → 下游读取、枚举与身份检查。按上游实现保留公开和私有边界，测试观察接口限测试构建。

## 3. 技术栈

Windows x64 首验。Auto 原生编译、Python 驱动、Node + TS 对照。上游按 RC 的 package.json 选择 Node ≥24.9.0、pnpm 11.28.5。使用独立临时运行目录，依赖安装与构建输出置于工作树之外，不在工作树创建链接。

## 4. 需求分析与背景调查

[设计 014 §1–5](../designs/014-native-harness.md) · [R1 路线](../roadmaps/native-harness.md#r1--从四个叶子文件开始) · [上游源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/misc.ts)

| 来源 | 路径 | Git blob |
|---|---|---|
| 实现 | `vendor/cosmokit/src/misc.ts` | `11ed0a8597b12314f99cf39db10fec71cede8067` |
| 测试 | 本片新增同输入探针 | 在 T-02 记录 |

misc.ts 没有运行时导入。vendor/cosmokit/src/array.ts 依赖 isNullable，vendor/cordis/src/events.ts 使用 defineProperty 和 Awaitable 等类型。该 vendor 包没有随包独立测试目录。本片新增 TS 原函数探针并记录类型检查结果。

本仓调研提交 `bd57a20`。用户已确认重置路线并制定计划。实施时先核对前置落地提交，写入限本仓的目标模块、对照入口、测试、映射和交付文档。依赖仓的实现另行按设计 §4 立项。历史原型和旧产品不参与本模块构建。

## 5. 详细设计

新增 `vendor/cosmokit/src/misc.at`、`vendor/cosmokit/tests/misc.spec.at` 和 `upstream/maps/vendor/cosmokit/src/misc.toml`。对应许可取自上游 `vendor/cosmokit/LICENSE`。映射至少含源与目标路径、源 blob、逐符号对应、分支、用例、消费者和未闭合差异。每处语言表达差异附上可验证理由。

1. 逐一映射 Dict、Get、Extract、MaybeArray、Promisify、Awaitable、Intersect。分别写合法调用与约束冲突样本，说明哪些 TS 约束由 Auto 泛型、类型别名或模块边界表达。只存在于类型层的语义也必须有可核实去向。

2. noop 返回 undefined。isNullable 精确识别 null 和 undefined，isNonNullable 为其补集。isPlainObject 按上游短路表达式求值，保留假值本身；真值分支判断非数组对象，避免把名字理解成原型检查。

3. filterKeys 的回调为 (key,value)，mapValues 为 (value,key)，valueMap 是同一导出的别名。使用 Object.entries 的自有可枚举字符串键次序，保留整数型键排序及普通键插入顺序。回调次数、返回对象及异常中断位置要一致。

4. pick、omit 缺少 keys 时取浅复制。pick 未强制时略过值为 undefined 的键，forced 时保留所选缺失键；omit 从副本移除。defineProperty 的两种重载要有消费者，返回原对象，对新属性设置可写、不可枚举并按原描述符规则处理重定义。覆盖 symbol 键。

5. 需要表达 JS 特有的 undefined、symbol 与属性描述符时，在 CosmoKit 的移植边界建最小 Auto 表示。通用的映射、迭代、闭包和所有权缺口回标准库或语言。禁止为测试手工预排输出。

### 规范增量

SD-01 在 `docs/designs/014-native-harness.md` §2.1 的已移植模块记录中，将 `vendor/cosmokit/src/misc.ts` 从待移植更新为实测范围，链接对应符号映射与报告，载明语言缺口（AC-01～03）。新一代采用设计作为模块契约来源，旧原型规范只作历史参考。

交付时另回标 `docs/roadmaps/native-harness.md` 的 R1 本行和真实前置。若存在未覆盖的本片必验行为，保留待验状态。

## 6. 测试设计

以下均待实施。第一条命令用于读取冻结源码，后两条是 PLAN-001 拟建的统一验证入口。工作树根执行，固定输入为 `9c2670d3bce5275e0d1610272958121af87787bb`，RC 副本使用原依赖锁。

```powershell
git -C D:/github/deepseek-harness show 9c2670d3:vendor/cosmokit/src/misc.ts
python tools/dsh/verify.py check-source 003 --repo D:/github/deepseek-harness
python tools/dsh/verify.py compare 003 --repo D:/github/deepseek-harness
```

新增 `tools/dsh/probes/cosmokit-misc.ts`，通过测试驱动从固定副本直接导入原 misc.ts，另用 TypeScript 编译器核定类型样本，记录各条输入和断言的本地来源。Auto 测试从正常模块入口调用。驱动保存实际命令、版本、二进制哈希、源 blob、每项输出和首个不同步骤。对象用首次观测的身份标签，缺字段、undefined、null 和异常分别编码。缺工具、空结果、跳过必验项、源错版或结果不同都要返回非零。变体只在隔离副本执行。

- V-01 对七个类型工具做 TS 与 Auto 编译对照，包含合法字符串及 symbol 键、缺失键产生不可用类型、数组不重复包装、可等待值及交叉约束。比较各样本编译成功或拒绝类别，单列当前不可表达项。
- V-02 输入 undefined、null、false、0、空串、数组、空对象、日期对象和函数，输出值及类型都要一致。用 array.ts 的 makeArray 调用方式验证空值与普通标量区分。
- V-03 按 b、10、2、a 插入属性，并附 symbol、不可枚举和继承属性。核对回调键序 2、10、b、a，值与键不同。中途抛错后无后续回调，valueMap 与 mapValues 身份一致。
- V-04 分别用未给 keys、空数组、重复键、缺失键、显式 undefined 和 forced 对照 pick/omit。验证嵌套对象保持身份，原对象无修改。定义隐藏属性后原对象相同、写后可读、枚举不可见。交换回调参数或漏掉 forced 的变体须失败。

## 7. 验收标准

- AC-01 七个类型工具和全部运行时导出均有映射及证据（V-01）。
- AC-02 空值、枚举、回调次序与上游原函数一致（V-02、V-03）。
- AC-03 浅复制、隐藏属性、引用身份和变体负控通过（V-03、V-04）。
- AC-04 独立复审核实源码、映射、原测归属和负控，确认无未解释的简化或手写 Rust 替代。合入后核实实现、证据与报告对应同一补丁。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-003/auto-musk`，分支 `plan-003-dev`。登记以下任务号。Flash 指 DeepSeek Flash，仅在输入与预期已冻结时派工。

- [x] T-01 核心负责人，前置PLAN-001 的驱动（默认在 002 后排期）。核对所有类型与导出，实编泛型和 symbol 键样例，冻结类型、缺失值、属性和回调轨迹表示。记录实测或最小阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 定型后 Flash，前置 T-01。新增 vendor/cosmokit/tests/misc.spec.at 及 TS 对照探针，保留源函数真实返回值类型与调用顺序，逐条登记 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现 misc.at 的类型映射、函数、别名和重载入口，验证隐藏属性与调用者的对象身份。逐分支核对 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-04 Flash 整理，核心负责人核签，前置 T-03。跑 §6 全部命令和负控，补全映射、许可及 SD-01，附来源和失败差异报告（owner_stage: work，AC-01～04）。
- [x] T-05 独立复审，前置 T-04。绑定提交与计划修订，重放 §6。独立增加数字字符串键、重复键及隐藏 symbol，复核 false、0 的实际返回与编译负例，给出逐项结论（owner_stage: review，AC-01～04）。
- [x] T-06 合入负责人，前置 T-05 通过。按 AGENTS.md 在 rebase 前后核实 guard，快进、落地复验、发布报告、回标、归档至当前代 archived/ 并清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，stage: new，PLAN-003 r1，outcome: pass，next: 核实PLAN-001 的驱动（默认在 002 后排期）的交付证据后进入 work T-01。已核对冻结源码身份和计划边界，双端测试和正式复审待执行。
- 2026-12-13，stage: work (T-01～T-04)，PLAN-003 r1，outcome: pass，next: 提交 `plan-003-dev` 后进入 `T-05` 独立复审。已落地 `auto-lang` 上游闭包 `Dyn`/`Object` 共享捕获与方法返回类型推断修复（`6798e0b19b`、`0cb8d64222`），完成 `vendor/cosmokit/src/misc.at`、`vendor/cosmokit/tests/{misc.spec.at,misc_consumer.at}`、`tools/dsh/probes/{cosmokit-misc.ts,cosmokit-misc-types.ts}`、`tools/dsh/verify.py` Plan 003 扩展、`upstream/licenses/cosmokit-LICENSE`、`upstream/maps/vendor/cosmokit/src/misc.toml`、`tests/test_dsh_003_cosmokit_misc.py` 及 `SD-01` 更新。
- 2026-12-13，stage: review (T-05)，PLAN-003 r1，reviewed_commit: `7f8870670d2602716f7fb4605f589a48795b2ad9`，outcome: pass，blocking_findings: 0，详参 `docs/reviews/003-dsh-cosmokit-misc.md`。独立重放 `check-source 003`、`compare 003 --keep-rc`（`traces=25`、`first_diff=null`）、`test_dsh_003_cosmokit_misc.py`（8/8 OK）、`compare 002`（2/2 Vitest, 16 traces）、`compare 001`（7/7 Vitest, 79 traces）及独立 OS 临时探针（数值串键/前导零/重复键/隐藏 symbol/`false` 与 `0` 区分/编译负例），均通过。
- 2026-12-13，stage: merge (T-06)，PLAN-003 r1，outcome: pass，发布交付报告 `docs/reports/003-dsh-cosmokit-misc.md`，回标 `docs/roadmaps/native-harness.md`，归档 Plan 至 `docs/plans/archived/003-dsh-cosmokit-misc.md` 并执行受保护 rebase + `--ff-only` 合入与清理。

## 10. 待澄清事项

类型映射和表示由 Auto 负责人定型。遇到 TS 条件类型没有直接表达时，先证明所有已扫描消费者的合法与拒绝调用等价。未覆盖的约束保留阻塞项，禁止以宽泛 any 替代后宣称完整。
