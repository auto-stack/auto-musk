---
plan_id: PLAN-002
status: completed
feature_name: HarnessError 错误基类、派生身份与因果链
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

# PLAN-002 · HarnessError 错误基类、派生身份与因果链

## 0. 变更摘要

新一代 R1，前置为PLAN-001。逐项保留 HarnessError 的构造、派生类型身份、稳定错误码和可选 cause，验证 Auto 的错误表示能被不同上层模块共享。

## 1. 目标

- 两个原测逐项通过且来源固定（AC-01）。
- 派生身份、分派和所有 cause 状态对齐（AC-02）。
- 跨模块引用、只读约束及实现负控符合预期（AC-03）。

## 2. 架构方案

(message, code, options?) → 基础错误初始化 → 写入 code 和实际构造类型名称 → 按类型和 code 分派 → 原始 cause。按上游实现保留公开和私有边界，测试观察接口限测试构建。

## 3. 技术栈

Windows x64 首验。Auto 原生编译、Python 驱动、Node + TS 对照。上游按 RC 的 package.json 选择 Node ≥24.9.0、pnpm 11.28.5。使用独立临时运行目录，依赖安装与构建输出置于工作树之外，不在工作树创建链接。

## 4. 需求分析与背景调查

[设计 014 §1–5](../designs/014-native-harness.md) · [R1 路线](../roadmaps/native-harness.md#r1--从四个叶子文件开始) · [上游源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/packages/util/error/src/index.ts)

| 来源 | 路径 | Git blob |
|---|---|---|
| 实现 | `packages/util/error/src/index.ts` | `dac2a1b412ef58c201fe107b6a08514f53be4ac7` |
| 测试 | `packages/util/error/tests/error.spec.ts` | `2012fbc596622d6f48856327603f086c51ab1e9c` |

入口只使用 JS Error 和 ErrorOptions。packages/llm/llm/src/error.ts 从 @deepseek-ai/dsh-error 导入并重新导出同一类；packages/fs/tool-fs/src/image-error.ts 也消费该基类。测试中的 SampleError 仅用于验证派生语义。

本仓调研提交 `bd57a20`。用户已确认重置路线并制定计划。实施时先核对前置落地提交，写入限本仓的目标模块、对照入口、测试、映射和交付文档。依赖仓的实现另行按设计 §4 立项。历史原型和旧产品不参与本模块构建。

## 5. 详细设计

新增 `packages/util/error/src/index.at`、`packages/util/error/tests/error.spec.at` 和 `upstream/maps/packages/util/error/src/index.toml`。对应许可取自上游 `LICENSE`。映射至少含源与目标路径、源 blob、逐符号对应、分支、用例、消费者和未闭合差异。每处语言表达差异附上可验证理由。

1. 逐符号对应 HarnessError、constructor(message, code, options?) 和 readonly code。保持 message 与 code 的位置、空串和大小写。按真实构造类型设置 name，直接构造为 HarnessError，派生构造为派生类型名。

2. 优先用 Auto 的结构、接口或组合保留基类判断、派生身份与错误链。外部调用者能以通用错误或 HarnessError 接收同一实例。派生者禁止按预先列出的名字匹配，也不能通过解析 message 判别错误。

3. options 未给、空对象、显式 cause 为 undefined、null、原始值、对象和嵌套错误分别对照属性存在性及对象身份。错误链使用实际引用。保留 name、message、code、cause 的可观察结构，栈中的引擎位置单独记录。

4. 用测试消费模块经重导出和直接路径接收同一实例。对 readonly 约束增加编译负例，映射 TypeScript 编译期约束与运行时属性差异。真实 LLM 消费端接入留待其所属计划。

### 规范增量

SD-01 在 `docs/designs/014-native-harness.md` §2.1 的已移植模块记录中，将 `packages/util/error/src/index.ts` 从待移植更新为实测范围，链接对应符号映射与报告，载明语言缺口（AC-01～03）。新一代采用设计作为模块契约来源，旧原型规范只作历史参考。

交付时另回标 `docs/roadmaps/native-harness.md` 的 R1 本行和真实前置。若存在未覆盖的本片必验行为，保留待验状态。

## 6. 测试设计

以下均待实施。第一条命令用于读取冻结源码，后两条是 PLAN-001 拟建的统一验证入口。工作树根执行，固定输入为 `9c2670d3bce5275e0d1610272958121af87787bb`，RC 副本使用原依赖锁。

```powershell
git -C D:/github/deepseek-harness show 9c2670d3:packages/util/error/src/index.ts
python tools/dsh/verify.py check-source 002 --repo D:/github/deepseek-harness
python tools/dsh/verify.py compare 002 --repo D:/github/deepseek-harness
```

在 RC 隔离副本中运行 `pnpm exec vitest run packages/util/error/tests/error.spec.ts`，保存逐项名称和结果。Auto 测试从正常模块入口调用。驱动保存实际命令、版本、二进制哈希、源 blob、每项输出和首个不同步骤。对象用首次观测的身份标签，缺字段、undefined、null 和异常分别编码。缺工具、空结果、跳过必验项、源错版或结果不同都要返回非零。变体只在隔离副本执行。

- V-01 核对源、测试和映射，运行上游两个原测并保存实测输出。通过 SampleError('operation failed','SAMPLE_FAILED',{cause}) 检查两种基类判断、name、message、code 和 cause 身份。
- V-02 直接构造 HarnessError('failed','FAILED')，对照 name。再引入未硬编码的第二种派生类型。令消息相同但 code 不同、code 相同但消息不同，消费者分派只由 code 决定。
- V-03 依次测试未提供 cause、显式 undefined、null、0、共享对象和两级错误链。比较存在位、值和引用标签。重复读取与重导出后仍指向同一对象。
- V-04 编译合法外部读取与非法覆盖 code 的样本，记录拒绝位置。将派生名固定为基类名、把 cause 字符串化或交换构造参数的变体均须被对照捕获。

## 7. 验收标准

- AC-01 两个原测逐项通过且来源固定（V-01、V-02）。
- AC-02 派生身份、分派和所有 cause 状态对齐（V-02、V-03）。
- AC-03 跨模块引用、只读约束及实现负控符合预期（V-03、V-04）。
- AC-04 独立复审核实源码、映射、原测归属和负控，确认无未解释的简化或手写 Rust 替代。合入后核实实现、证据与报告对应同一补丁。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-002/auto-musk`，分支 `plan-002-dev`。登记以下任务号。Flash 指 DeepSeek Flash，仅在输入与预期已冻结时派工。

- [x] T-01 核心负责人，前置PLAN-001。确定 Auto 的错误身份、派生、可选字段表示和合法/非法调用探针。记录实测或最小阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 定型后 Flash，前置 T-01。移植 tests/error.spec.at，加入相同 code 与不同 cause 的双端输入及重导出消费者，逐条登记 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。在 index.at 实现构造与身份语义，接入 001 的 compare 并运行跨模块验证。逐分支核对 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-04 Flash 整理，核心负责人核签，前置 T-03。跑 §6 全部命令和负控，补全映射、许可及 SD-01，附来源和失败差异报告（owner_stage: work，AC-01～04）。
- [x] T-05 独立复审，前置 T-04。绑定提交与计划修订，重放 §6。独立增添一种派生类型并经共享接口读取，验证字段存在性、原始对象身份及错误码分派，给出逐项结论（owner_stage: review，AC-01～04）。
- [x] T-06 合入负责人，前置 T-05 通过。按 AGENTS.md 在 rebase 前后核实 guard，快进、落地复验、发布报告、回标、归档至当前代 archived/ 并清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，stage: new，PLAN-002 r1，outcome: pass，next: 核实PLAN-001的交付证据后进入 work T-01。已核对冻结源码身份和计划边界，双端测试和正式复审待执行。
- 2026-12-13，stage: review (T-05)，PLAN-002 r1，`reviewed_commit: 18543972ae0067c3562610f88f4ed2958dbb7620`，`outcome: pass`，`blocking_findings: 0`；详见证据与独立第 3 派生类型探针（`RateLimitError as HarnessErrorLike`）报告：[docs/reviews/002-dsh-harness-error.md](../reviews/002-dsh-harness-error.md)。
- 2026-12-13，stage: merge (T-06)，PLAN-002 r1，已补齐上游 `auto-lang`（`adca939265`、`e046d32044`）、发布交付报告（[docs/reports/002-dsh-harness-error.md](../reports/002-dsh-harness-error.md)）、回标 `docs/roadmaps/native-harness.md` 与 SD-01，归档至 `docs/plans/archived/002-dsh-harness-error.md` 并通过主干落地复验。

## 10. 待澄清事项

类型负责人在 T-01 证明组合或接口可保持调用者所依赖的身份判断。缺失通用能力时先评估标准错误库，再评估 Auto 语言；保留失败调用，不引入仅供该模块的语言特例。
