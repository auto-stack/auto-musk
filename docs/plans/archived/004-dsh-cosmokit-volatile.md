---
plan_id: PLAN-004
status: completed
feature_name: CosmoKit Volatile 配置快照与引用更新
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

# PLAN-004 · CosmoKit Volatile 配置快照与引用更新

## 0. 变更摘要

新一代 R1，前置为PLAN-001 和 PLAN-003。逐分支移植 Volatile 的不可变快照、稳定引用、按路径枚举和更新协议。为后续配置热更新保留原始语义。

## 1. 目标

- 共享引用路径和枚举顺序与 RC 一致（AC-01）。
- 快照、拒绝路径和跨模块协议均通过（AC-02）。
- 更新保留身份，失败候选不污染目标，变体被捕获（AC-03）。

## 2. 架构方案

输入值 → snapshot → 稳定 get 引用 → volatileEntries 按路径发现 → updateVolatile 提交已验证快照。按上游实现保留公开和私有边界，测试观察接口限测试构建。

## 3. 技术栈

Windows x64 首验。Auto 原生编译、Python 驱动、Node + TS 对照。上游按 RC 的 package.json 选择 Node ≥24.9.0、pnpm 11.28.5。使用独立临时运行目录，依赖安装与构建输出置于工作树之外，不在工作树创建链接。

## 4. 需求分析与背景调查

[设计 014 §1–5](../designs/014-native-harness.md) · [R1 路线](../roadmaps/native-harness.md#r1--从四个叶子文件开始) · [上游源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/volatile.ts)

| 来源 | 路径 | Git blob |
|---|---|---|
| 实现 | `vendor/cosmokit/src/volatile.ts` | `a64c35f253e1619c20b8f95ee32fab0e1eb2684b` |
| 测试 | `scripts/volatile-config.spec.ts` | `75d2a5f1f60df22d26f7b74b82c318be31cdb170` |

volatile.ts 没有运行时 import。vendor/schemastery/src/index.ts 用 createVolatile，vendor/loader/src/config/entry.ts 的 _commitVolatile 解析并验证候选后调用 updateVolatile。scripts/volatile-config.spec.ts 第 121 行直接验证共享容器与循环路径。依赖 Schemastery 和 deepEqual 的其余用例在归属模块联验。

本仓调研提交 `bd57a20`。用户已确认重置路线并制定计划。实施时先核对前置落地提交，写入限本仓的目标模块、对照入口、测试、映射和交付文档。依赖仓的实现另行按设计 §4 立项。历史原型和旧产品不参与本模块构建。

## 5. 详细设计

新增 `vendor/cosmokit/src/volatile.at`、`vendor/cosmokit/tests/volatile.spec.at` 和 `upstream/maps/vendor/cosmokit/src/volatile.toml`。对应许可取自上游 `vendor/cosmokit/LICENSE`。映射至少含源与目标路径、源 blob、逐符号对应、分支、用例、消费者和未闭合差异。每处语言表达差异附上可验证理由。

1. 对应 VolatileSnapshot、Volatile、WritableVolatile、write、snapshot、createVolatile、isVolatile、volatileEntries、updateVolatile。保持稳定的共享协议标识 cosmokit.volatile.write，保证同一进程中两个模块入口能互认。公开读接口和内部写入口分离。

2. snapshot 递归复制并冻结数组与普通对象，保留标量、null 和 undefined。拒绝函数、祖先环以及不受支持的对象原型，TypeError 类别和消息取自 TS。使用当前祖先链并在退出时清除，允许兄弟共享同一输入对象。原输入仍可修改。

3. volatileEntries 在遇到引用时返回当前字符串路径和同一 ref，根路径为空数组。按可枚举键次序访问普通对象和数组，跳过不透明对象及当前祖先环，不进入引用快照。共享容器在不同路径分别出现。此路径与 snapshot 的循环处理不同。

4. updateVolatile(target,source) 直接提交 source.get() 表示的已验证快照。target 身份保持，旧快照仍有效，后续源更新不改变此前提交的目标。校验失败的候选不得调用更新。完整 loader 的普通配置变动和 Fiber 生命周期另由 R3 验证。

### 规范增量

SD-01 在 `docs/designs/014-native-harness.md` §2.1 的已移植模块记录中，将 `vendor/cosmokit/src/volatile.ts` 从待移植更新为实测范围，链接对应符号映射与报告，载明语言缺口（AC-01～03）。新一代采用设计作为模块契约来源，旧原型规范只作历史参考。

交付时另回标 `docs/roadmaps/native-harness.md` 的 R1 本行和真实前置。若存在未覆盖的本片必验行为，保留待验状态。

## 6. 测试设计

以下均待实施。第一条命令用于读取冻结源码，后两条是 PLAN-001 拟建的统一验证入口。工作树根执行，固定输入为 `9c2670d3bce5275e0d1610272958121af87787bb`，RC 副本使用原依赖锁。

```powershell
git -C D:/github/deepseek-harness show 9c2670d3:vendor/cosmokit/src/volatile.ts
python tools/dsh/verify.py check-source 004 --repo D:/github/deepseek-harness
python tools/dsh/verify.py compare 004 --repo D:/github/deepseek-harness
```

在 RC 隔离副本执行 `pnpm exec vitest run scripts/volatile-config.spec.ts -t "enumerates references through shared config containers"`，标明整份文件的运行状态。用 TS 原模块补测快照和更新。Auto 测试从正常模块入口调用。驱动保存实际命令、版本、二进制哈希、源 blob、每项输出和首个不同步骤。对象用首次观测的身份标签，缺字段、undefined、null 和异常分别编码。缺工具、空结果、跳过必验项、源错版或结果不同都要返回非零。变体只在隔离副本执行。

- V-01 固定原测的共享容器场景。list 中两份 shared 均有 live 引用，config.self 指向自身。断言路径依次为 [list,0,live]、[list,1,live] 且索引为字符串，两个 ref 相同；根引用产生单个空路径。
- V-02 复制嵌套数组和无原型普通对象后修改原件，快照值不变。分别写入根和子项应受阻，原输入仍可写。构造祖先环、函数、非普通对象，核对 TypeError 和精确消息；共享子树合法。
- V-03 保存 target 和其旧快照，提交 source 后观察目标身份、新旧快照身份、两次 get 和源再次更新的结果。用无效输入模拟消费者拒绝候选，验证目标不变。另核实跨模块识别及普通伪同名字符串键的拒绝。
- V-04 把祖先链改成全局 visited、把更新改为替换 target、把复制改为浅复制，分别验证双路径、稳定引用和原输入修改用例能捕获差异。列出原测试文件全部案例的归属，区分本片直接移植和待后续集成的断言。

## 7. 验收标准

- AC-01 共享引用路径和枚举顺序与 RC 一致（V-01）。
- AC-02 快照、拒绝路径和跨模块协议均通过（V-02、V-03）。
- AC-03 更新保留身份，失败候选不污染目标，变体被捕获（V-03、V-04）。
- AC-04 独立复审核实源码、映射、原测归属和负控，确认无未解释的简化或手写 Rust 替代。合入后核实实现、证据与报告对应同一补丁。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-004/auto-musk`，分支 `plan-004-dev`。登记以下任务号。Flash 指 DeepSeek Flash，仅在输入与预期已冻结时派工。

- [x] T-01 核心负责人，前置PLAN-001 和 PLAN-003。核对原始协议键、共享身份和冻结策略，实编引用、递归类型与拷贝探针并绑定 003 的可复用表示。记录实测或最小阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 定型后 Flash，前置 T-01。新增 vendor/cosmokit/tests/volatile.spec.at 和差分输入，映射上游第 121 行用例及快照相关断言，逐条登记 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现 volatile.at，接入双模块调用者、快照与按路径枚举，证明同一目标引用可正确更新。逐分支核对 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-04 Flash 整理，核心负责人核签，前置 T-03。跑 §6 全部命令和负控，补全映射、许可及 SD-01，附来源和失败差异报告（owner_stage: work，AC-01～04）。
- [x] T-05 独立复审，前置 T-04。绑定提交与计划修订，重放 §6。用共享环、多次提交与失败候选独立复验，核对原测可直接覆盖的范围和待集成部分，给出逐项结论（owner_stage: review，AC-01～04）。
- [x] T-06 合入负责人，前置 T-05 通过。按 AGENTS.md 在 rebase 前后核实 guard，快进、落地复验、发布报告、回标、归档至当前代 archived/ 并清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，stage: new，PLAN-004 r1，outcome: pass，next: 核实PLAN-001 和 PLAN-003的交付证据后进入 work T-01。已核对冻结源码身份和计划边界，双端测试和正式复审待执行。
- 2026-12-13，stage: work (T-01～T-04)，PLAN-004 r1，outcome: pass，next: 提交 `plan-004-dev` 后进入 `T-05` 独立复审。完成 `vendor/cosmokit/src/misc.at` 容器堆索引无环装箱（`JS_BOX_REF` / `JS_FROZEN_ARRAY`，兼容 `A2xObject` 的 `ObjectCycle` 守卫）、`vendor/cosmokit/src/volatile.at`、`vendor/cosmokit/tests/{volatile.spec.at,volatile_consumer.at}`、`tools/dsh/probes/{cosmokit-volatile.ts,cosmokit-volatile-types.ts}`、`tools/dsh/verify.py` Plan 004 扩展、`upstream/dsh.lock`、`upstream/maps/vendor/cosmokit/src/volatile.toml`（含 17 条原测断言逐项去向表）、`tests/test_dsh_004_cosmokit_volatile.py` 及 `SD-01` 更新。
- 2026-12-13，stage: review (T-05)，PLAN-004 r1，reviewed_commit: `6418ca098c864c687dd59434380f5da27c55beb5`，outcome: pass，blocking_findings: 0，详参 `docs/reviews/004-dsh-cosmokit-volatile.md`。独立重放 `check-source 004`、`compare 004 --keep-rc`（`vitest=1/1`, `vitest_total_count=17`, `traces=8`, `first_diff=null`）、`test_dsh_004_cosmokit_volatile.py`（8/8 OK）、`compare 003`（25 traces）、`compare 002`（2/2 Vitest, 16 traces）、`compare 001`（7/7 Vitest, 79 traces）、全部 17 条原测归属审计及独立 OS 临时探针（`v1->v2->v3` 多轮更新、共享+环组合、失败候选隔离、伪键拒绝、`VolatileSnapshot` 编译拒绝），均通过。
- 2026-12-13，stage: merge (T-06)，PLAN-004 r1，outcome: pass，发布交付报告 `docs/reports/004-dsh-cosmokit-volatile.md`，回标 `docs/roadmaps/native-harness.md`，归档 Plan 至 `docs/plans/archived/004-dsh-cosmokit-volatile.md` 并执行受保护 rebase + `--ff-only` 合入与清理。

## 10. 待澄清事项

运行时负责人核实递归不可变值、协议标识及引用身份。若 Auto 端只能序列化往返而丢失引用关系，先提交最小身份复现。003 的枚举与属性模型须复核适用性，不能引入 TS 源码不存在的产品层依赖。
