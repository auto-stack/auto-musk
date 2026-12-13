# Auto Musk · DSH 源码级原生移植路线

> 2026-12-13 · [设计 014](../designs/014-native-harness.md) · 冻结 `dsh-v0.2.2-rc.5`（`9c2670d3`）。新计划序列从 001 开始。当前处于设计与计划阶段。

## R1 · 从四个叶子文件开始

RC 的以下四个 TS 实现文件均没有运行时 import。`dsh-deque` 和 `dsh-error` 清单中的 Cordis 为 peer/dev 声明。`vendor/cordis/src/context.ts` 已依赖多个运行服务，`packages/util/chunked-list/src/index.ts` 还依赖 zod，均留待前置能力明确后安排。

| 执行顺序 | 源文件与计划 | 前置 | 交付判据 | 状态 |
|---|---|---|---|---|
| 1 | [PLAN-001 · Deque](../plans/archived/001-dsh-deque.md) · `packages/util/deque/src/index.ts` | 固定 RC | 建最小基线、对照入口与首个 Auto 模块。7 项原测逐项对应，检查清槽、回绕与扩缩容 | 已完成（[报告](../reports/001-dsh-deque.md) · [复审](../reviews/001-dsh-deque.md)） |
| 2 | [PLAN-002 · HarnessError](../plans/archived/002-dsh-harness-error.md) · `packages/util/error/src/index.ts` | [PLAN-001](../plans/archived/001-dsh-deque.md) | 2 项原测、派生类型、错误码与 cause 身份保持 | 已完成（[报告](../reports/002-dsh-harness-error.md) · [复审](../reviews/002-dsh-harness-error.md)） |
| 3 | [PLAN-003 · CosmoKit misc](../plans/archived/003-dsh-cosmokit-misc.md) · `vendor/cosmokit/src/misc.ts` | 001 对照入口 | 类型工具与运行时函数、枚举次序、回调、属性描述符逐符号对照 | 已完成（[交付报告](../reports/003-dsh-cosmokit-misc.md) · [复审](../reviews/003-dsh-cosmokit-misc.md) · [映射](../../upstream/maps/vendor/cosmokit/src/misc.toml)） |
| 4 | [PLAN-004 · CosmoKit volatile](../plans/archived/004-dsh-cosmokit-volatile.md) · `vendor/cosmokit/src/volatile.ts` | 001 对照入口、003 的值表示 | 冻结快照、稳定引用、路径枚举和更新通过双端实测 | 已完成（[交付报告](../reports/004-dsh-cosmokit-volatile.md) · [复审](../reviews/004-dsh-cosmokit-volatile.md) · [映射](../../upstream/maps/vendor/cosmokit/src/volatile.toml)） |

默认按表串行，前置指已复审并落地。002 和 003 共享测试入口，排期顺序与 TS 导入依赖分开记录。001 的建表和工具只服务首个真实移植。每个计划发现语言缺口时按[设计 §4](../designs/014-native-harness.md#4-auto-能力缺口与-rust-边界)交接，保留阻塞用例和精确的恢复条件。

R1 签收时四个文件均能通过正常 Auto 构建入口运行。报告列出符号和分支覆盖、上游原测与新增探针、差异、工具链改进、手写 Rust 占比及遗留缺口。此时尚未交付完整 CosmoKit 或可执行的 DSH 产品。

## 依赖驱动的后续批次

以下按依赖安排，先由 001 的工作区清单与源文件依赖校正边界，再拆具体计划。只有上游切片及其入口可复验后才分配编号。

| 阶段 | 从下到上 | 交付验证 |
|---|---|---|
| R2 · 运行依赖 | 补齐 CosmoKit array、types、string、time 和 index 导出；验证 Schemastery、Cordis 的外部依赖。按文件图处理 utils、Context、Fiber、反射、服务和事件的依赖环 | 从真实消费方导入。原始测试和补充探针验证对象身份、注入、事件传播、回收与异常次序 |
| R3 · 装配 | vendor 的 loader、include、group 等配套模块，再到 app-boot 与 bundle 装配。解析入口与激活服务分开验收 | 未修改的 DSH 配置逐层对照。用最小已移植服务完成注入和逆序回收，整套 headless 激活待 R5 |
| R4 · 核心能力 | 依赖图中的其余工具、Session V4、请求投影、LLM 类型和适配器、工具执行器与策略、ReactLoopAgent | 同一会话双向续读；同一模型流、错误、并发工具和取消序列逐分支一致。每个上游文件有移植或明确缺口记录 |
| R5 · CLI | 补齐 base 与 headless 的真实依赖闭包、启动参数、配置与输出投影 | 原脚本替换可执行文件跑通。比较 stdout、stderr、退出码和工作目录副作用。启动 CLI 同负载能效对照 |
| R6 · 扩展与客户端 | 按官方包实际依赖接入工具、审批、上下文、Skills、MCP、子 Agent、SDK、ACP 等。处理客户端、桌面宿主及平台模块 | 原始扩展配置、前后端协议与真窗用例可重放。桌面与后端分别测量。R5 用到的包随 R5 提前交付 |
| R7 · 发布和跟踪 | Windows、Linux、macOS 分平台验证，固定上游更新演练 | 每个平台给出兼容矩阵、未覆盖范围、性能和能耗原值、依赖与许可证。按提交差异完成一次移植更新和回归 |

<a id="history"></a>
<a id="m1--windows-原生-headless-闭环"></a>
<a id="m2"></a>

## M0 · 原型与取消记录

- 原 M1 的 Windows headless 闭环归为 M0。旧 [108](../plans/archived/pre-dsh/108-native-harness-host.md)、[109](../plans/archived/pre-dsh/109-native-harness-agent-loop.md)、[110](../plans/archived/pre-dsh/110-native-harness-session-store.md)、[111](../plans/archived/pre-dsh/111-native-harness-ape-tools.md) 已按当时的原型契约交付。五套测试 72 项通过，使用本机模型。原型成绩单见 [111 报告](../reports/111-native-harness-ape-tools.md#实测)。
- 原 M2 的 [112](../plans/archived/pre-dsh/112-native-harness-service-registry.md)、[113](../plans/archived/pre-dsh/113-native-harness-model-providers.md)、[114](../plans/archived/pre-dsh/114-native-harness-tool-registry.md)、[115](../plans/archived/pre-dsh/115-native-harness-agent-scheduling.md)、[116](../plans/archived/pre-dsh/116-native-harness-native-io-benchmark.md)、[117](../plans/archived/pre-dsh/117-native-harness-interactive-cli.md)、[118](../plans/archived/pre-dsh/118-native-harness-workspace-tools.md)、[119](../plans/archived/pre-dsh/119-native-harness-autoui-desktop.md) 于 2026-12-13 依用户决定全部取消，均未实施。原路线其余候选由 R1～R7 取代。
- 历史序列固定在 [pre-dsh](../plans/archived/pre-dsh/) 下，保留原始编号。原型计划引用请写“旧 PLAN-编号”并附路径。新一代工作树和计划沿用仓库命名约定。旧产品默认入口切换、旧数据迁移及 auto-ai 回迁另行决策。
