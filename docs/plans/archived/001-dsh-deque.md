---
plan_id: PLAN-001
status: completed
feature_name: Deque 环形双端队列与首个 Auto 原生对照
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

# PLAN-001 · Deque 环形双端队列与首个 Auto 原生对照

## 0. 变更摘要

新一代 R1，前置为冻结 RC。以 DSH 的 `Deque<T>` 为首个真实移植模块。随模块建立可重复运行的上游与 Auto 对照入口，验证泛型槽位、引用身份和存储回收。

## 1. 目标

- 固定来源可验证，错误输入无法通过来源检查（AC-01）。
- 七项原测试全过，全部方法、分支和存储策略有双端证据（AC-02）。
- 引用与容量行为一致，负控能捕获错误实现（AC-03）。

## 2. 架构方案

固定 TS → 原始 Vitest + 操作轨迹 → 同一轨迹驱动 Auto Deque → 逐步比较 size、返回值、逻辑顺序、槽位和容量。按上游实现保留公开和私有边界，测试观察接口限测试构建。

## 3. 技术栈

Windows x64 首验。Auto 原生编译、Python 驱动、Node + TS 对照。上游按 RC 的 package.json 选择 Node ≥24.9.0、pnpm 11.28.5。使用独立临时运行目录，依赖安装与构建输出置于工作树之外，不在工作树创建链接。

## 4. 需求分析与背景调查

[设计 014 §1–5](../designs/014-native-harness.md) · [R1 路线](../roadmaps/native-harness.md#r1--从四个叶子文件开始) · [上游源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/packages/util/deque/src/index.ts)

| 来源 | 路径 | Git blob |
|---|---|---|
| 实现 | `packages/util/deque/src/index.ts` | `8d117b749980fbc413b4ff1a549cbc920949fd2d` |
| 测试 | `packages/util/deque/tests/deque.spec.ts` | `d5852834619f6c86ff8345bef326d2c81db0126f` |

上游模块没有运行时导入，包清单的 Cordis 为 peer/dev。消费者包括 packages/api/gateway/src/stream-server.ts 和 packages/api/session-controller/src/control.ts。原测用 backingStorage 读取私有 buffer，要求验证实际存储。旧 harness/prepare.py 只提供 A2R 构建经验。

本仓调研提交 `bd57a20`。用户已确认重置路线并制定计划。实施时先核对前置落地提交，写入限本仓的目标模块、对照入口、测试、映射和交付文档。依赖仓的实现另行按设计 §4 立项。历史原型和旧产品不参与本模块构建。

## 5. 详细设计

新增 `packages/util/deque/src/index.at`、`packages/util/deque/tests/deque.spec.at` 和 `upstream/maps/packages/util/deque/src/index.toml`。对应许可取自上游 `LICENSE`。映射至少含源与目标路径、源 blob、逐符号对应、分支、用例、消费者和未闭合差异。每处语言表达差异附上可验证理由。

1. 镜像 `Deque<T>`、MIN_CAPACITY=16、buffer、head、count、size、pushBack、pushFront、popFront、clear、ensureCapacity、compact、resize。对象元素按引用保存。空槽与内容为 undefined 的占用槽须能通过队列状态区分。Auto 名字调整逐项入映射。

2. pushBack 在 head+count 处落位，越界回绕一次。pushFront 在首部前移，0 回到容量减一。两者在满时先翻倍。popFront 空时返回 undefined；有值时先取值并清除旧槽，再移动 head、减 count、调用 compact。禁止整表前移。

3. compact 在 count=0 时仅将 head 归零。非空、容量大于 16 且 count≤容量/4 时减半，下限 16。resize 按逻辑顺序复制活跃区，head 归零。clear 替换为新的 16 槽存储，外部持有旧存储也能区分新旧身份。

4. 新增 upstream/dsh.lock、upstream/maps/packages/util/deque/src/index.toml、tools/dsh/verify.py。工具只负责来源核验、构建、测试和比较。按 RC 的工作区路径枚举清单，区分运行、类型、peer/dev、配置加载和未知边，按源文件复查首批四个叶子。图和统计输出到临时目录。任何未知边保留待查。

5. 首个驱动提供 check-source、compare 两个子命令，参数为三位计划号与 --repo。校验 lock、映射和输入 blob 后才执行。用隔离的 RC 源执行测试，保持 TS 实现原样。Auto 端通过独立测试包导入目标模块，记录实际编译命令、生成链路和二进制哈希。后续计划复用驱动，不复制编译逻辑。

### 对照入口的首个交付

T-01 先在隔离目录复现 RC 测试。核对 `pnpm-workspace.yaml` 的 blob 为 `02bb4f0fb5a0eefc776c69ef0133e99af7899640`，`pnpm-lock.yaml` 为 `9a84d64b213cb37f074294d8f62c69eb789a8c9a`。查明包解析指向本版源码或本版构建产物。清单枚举排除工作区根和无关嵌套夹具。

T-02 定义逐步输入和输出。最小轨迹为 `pushBack(A) → pushFront(B) → popFront() → popFront() → popFront()`，其中 A、B 是内容相等的不同对象。应依次弹出 B、A、undefined，size 序列为 1、2、1、0、0。每步附 head、容量、槽位占用和对象身份。

T-03 用 Auto 工程入口导入实际 `index.at`。先验证 `auto rust src/main.at` 的包生成路径和原生链接，保留编译器版本、模块来源、生成文件与进程输出。若工具链接口已变化，记录等价命令和生成证据。构建、运行、对照分别计退出状态。测试夹具不能另写一份队列逻辑。

### 规范增量

SD-01 在 `docs/designs/014-native-harness.md` §2.1 的已移植模块记录中，将 `packages/util/deque/src/index.ts` 从待移植更新为实测范围，链接对应符号映射与报告，载明语言缺口（AC-01～03）。新一代采用设计作为模块契约来源，旧原型规范只作历史参考。

交付时另回标 `docs/roadmaps/native-harness.md` 的 R1 本行和真实前置。若存在未覆盖的本片必验行为，保留待验状态。

## 6. 测试设计

以下均待实施。第一条命令用于读取冻结源码，后两条是 PLAN-001 拟建的统一验证入口。工作树根执行，固定输入为 `9c2670d3bce5275e0d1610272958121af87787bb`，RC 副本使用原依赖锁。

```powershell
git -C D:/github/deepseek-harness show 9c2670d3:packages/util/deque/src/index.ts
python tools/dsh/verify.py check-source 001 --repo D:/github/deepseek-harness
python tools/dsh/verify.py compare 001 --repo D:/github/deepseek-harness
```

在 RC 隔离副本中运行 `pnpm exec vitest run packages/util/deque/tests/deque.spec.ts`，保存逐项名称和结果。Auto 测试从正常模块入口调用。驱动保存实际命令、版本、二进制哈希、源 blob、每项输出和首个不同步骤。对象用首次观测的身份标签，缺字段、undefined、null 和异常分别编码。缺工具、空结果、跳过必验项、源错版或结果不同都要返回非零。变体只在隔离副本执行。

- V-01 枚举工作区应得 397 份清单（含 vendor 9），逐项断言四个首批源文件。改用 alpha、替换源码 blob、删一个符号、让子进程失败，检查程序都要非零退出并指出原因。
- V-02 运行原测 7 项并与 Auto 逐项对应。覆盖空队列和 FIFO、头插、未扩容回绕、回绕与扩缩容、弹出清引用、clear 后复用、undefined 元素。原测文件在 RC 副本执行，禁止重写断言以适应目标。
- V-03 尾插 0…31，弹出 23 个时 count=9 且容量 32。再弹一次容量 16，剩 24…31。再追加到 127 并按序弹空。另做已满且 head 非零的增长，逐步对照物理槽位、head 和容量。
- V-04 放入两个不同但内容相等的对象。取出首个时身份相同且原槽已清，第二个仍存活。对清空前后缓冲区做身份检查。用泛型数值、对象和可空值三种实例运行。构造故意保留引用及阈值写成严格小于的测试变体，均应触发失败。

## 7. 验收标准

- AC-01 固定来源可验证，错误输入无法通过来源检查（V-01）。
- AC-02 七项原测试全过，全部方法、分支和存储策略有双端证据（V-02、V-03）。
- AC-03 引用与容量行为一致，负控能捕获错误实现（V-03、V-04）。
- AC-04 独立复审核实源码、映射、原测归属和负控，确认无未解释的简化或手写 Rust 替代。合入后核实实现、证据与报告对应同一补丁。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-001/auto-musk`，分支 `plan-001-dev`。登记以下任务号。Flash 指 DeepSeek Flash，仅在输入与预期已冻结时派工。

- [x] T-01 核心负责人，前置冻结 RC。核对 Git 对象、原测入口，实编 Auto 的泛型可空槽和对象身份探针，冻结等价表示、编译命令与差分格式。记录实测或最小阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 定型后 Flash，前置 T-01。建立锁、映射、清单核验和 tests/deque.spec.at 对应的七项输入，捕获原始 Vitest 报告，逐条登记 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。在 index.at 实现环形存储和全部方法，接通 tools/dsh/verify.py 的原生构建与逐步比较。逐分支核对 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-04 Flash 整理，核心负责人核签，前置 T-03。跑 §6 全部命令和负控，补全映射、许可及 SD-01，附来源和失败差异报告（owner_stage: work，AC-01～04）。
- [x] T-05 独立复审，前置 T-04。绑定提交与计划修订，重放 §6。独立复验边界 9→8、清槽、空值与原测来源，排查以 Rust 容器或线性表替代环形算法，给出逐项结论（owner_stage: review，AC-01～04）。
- [x] T-06 合入负责人，前置 T-05 通过。按 AGENTS.md 在 rebase 前后核实 guard，快进、落地复验、发布报告、回标、归档至当前代 archived/ 并清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，stage: new，PLAN-001 r1，outcome: pass，next: work T-01。已核对冻结源码身份和计划边界，双端测试和正式复审待执行。
- 2026-12-13，stage: review，PLAN-001 r1，reviewed_commit: `bd2547dcf7d836e8e8a1d029827022219d41dc37`，outcome: pass（见 [001-dsh-deque review](../reviews/001-dsh-deque.md)），next: merge T-06。独立复审重放全部 §6 命令与 8 项测试套件（含 6 项负控）全部通过，确认纯 Auto 环形实现及生成 Rust 产物无 `VecDeque`/线性搬移，0 阻塞发现。
- 2026-12-13，stage: merge，PLAN-001 r1，outcome: pass（见 [001-dsh-deque report](../reports/001-dsh-deque.md)）。已更新路线与设计文档 SD-01，归档至 `docs/plans/archived/001-dsh-deque.md` 并准备 rebase / `--ff-only` 合回主分支。

## 10. 待澄清事项

泛型、引用赋值或存储观察缺口由 Auto 负责人用最小源复现。要求真实元素引用和底层存储证据。若需用 Rust VecDeque 才能运行，则本片保持待补，先处理 Auto 缺口。
