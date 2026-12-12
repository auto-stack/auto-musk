# Auto Musk 原生通用 Harness 路线

> 2026-12-13。通常按里程碑和前置证据推进。本文是新版 Harness 的交付状态入口。[长期设计](../designs/014-native-harness.md)

## M1 · Windows 原生 headless 闭环

**目标**。同一个从 Auto 构建的独立原生命令，通过具名 profile 启动，读取本地模拟 HTTP 模型的流，运行一个由 APE 加载的 Auto 工具，继续生成并退出。第二个进程用同一 session 继续对话，读取已提交工具结果。显式替换为另一个 APE 包时，模型可见结果随贡献改变。

**参考**。DSH `dsh-v0.2.2-rc.5` / `9c2670d3bce5275e0d1610272958121af87787bb`。测量记录产物、模型 fixture、工作区、依赖和相应 Git 提交。 [上游发行](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.2-rc.5)

| 切片 | 前置 | 状态 | 交付验证 |
|---|---|---|---|
| 原生启动与 profile | 当前仓和可执行的 Auto/Rust 工具链 | 已交付 [PLAN-108](../plans/archived/108-native-harness-host.md)（[规范](../specs/modules/harness-host.md)） | 可独立运行的编译产物，确定性配置组装，启动失败回收与隔离旧版 |
| 流式模型与默认循环 | 108 的实际构建入口、服务合同及产物 | 已交付 [PLAN-109](../plans/archived/109-native-harness-agent-loop.md)（[规范](../specs/modules/harness-run-loop.md)） | CLI 进程对同一个模型端口成功、取消、失败结算。步骤事件和第二请求可追踪 |
| 会话日志与恢复 | 109 的已提交事件与请求投影合同 | 已交付 [PLAN-110](../plans/archived/110-native-harness-session-store.md)（[规范](../specs/modules/harness-session-store.md)） | 第二进程从磁盘事实重建请求并续跑；租约、格式/尾部/工作区/同步失败负控与三个强杀停点可复现，结果不重跑 |
| APE 工具与完整闭环 | 109 的工具调用边界、110 的持久日志 | 已交付 [PLAN-111](../plans/archived/111-native-harness-ape-tools.md)（[规范](../specs/modules/harness-ape-tools.md)；上游准入切片为 auto-lang 的 PLAN-1333） | 两个可替换的真实 ABC 包经侧车进程真实执行，步快照、复查、预算与撤权限定分派，重启证据与五样本本地基准可复现 |

签收顺序为 108 → 109 → 110 → 111。111 的 APE 公开入口和 ABI 研究可先于 110 交付进行，只使用独立临时夹具。写入公共 host、事件、会话与工具集成须由在途计划的单一写入者负责。首批只写 auto-musk，遇到必要的上游变更以明确的契约缺口单独交接。

**M1 完成条件**

- 原生产物能在隔离临时目录运行，使用自身配置根和会话根，通过 108–111 的原始验收命令。
- 同一命令完成“模型流 → 安装包工具 → 第二次模型请求 → 退出 → 读同一会话续跑”，默认和替换实现、正常路径和负控的事件可核对。
- 无模型凭据或常驻服务也能跑确定性验证。Windows 的本地对照至少取得可复跑的启动、进程树内存、产物体积与会话恢复数据，阶段报告如实登记缺失的上游对照。

<a id="m2"></a>

## M2 · Windows 通用内核与双端交互

2026-12-13 拆分。M1 已签收，五套测试合计 72 项通过，模型为本地夹具。[交付与测量](../reports/111-native-harness-ape-tools.md#实测) · [源码对照原则](../designs/014-native-harness.md#61-m2-的源码对照与兼容边界)

### M2-A · 通用内核

| 计划 | 前置 | 状态 | 交付验证 |
|---|---|---|---|
| [PLAN-112](../plans/112-native-harness-service-registry.md) 服务注册与 Profile 组装 | M1 | 可先定型 | 新提供者只增加注册项与实现，依赖、覆盖、逆序回收通过 |
| [PLAN-113](../plans/113-native-harness-model-providers.md) 模型接口、DeepSeek 直连与 aaid | 112 | 待前置 | 直连与网关经独立协议进入同一循环，流、工具、取消、用量可核对 |
| [PLAN-114](../plans/114-native-harness-tool-registry.md) 通用工具注册与 APE 扩展 | 113 | 待前置 | 两种不同 schema 同步可见，新增包无需改宿主，撤权能阻止执行 |
| [PLAN-115](../plans/115-native-harness-agent-scheduling.md) Agent 循环、重试与并发结算 | 114 | 待前置 | 失败尝试、重试、并发、干预、恢复都有确定顺序 |
| [PLAN-116](../plans/116-native-harness-native-io-benchmark.md) 原生宿主 I/O 优化与 DSH 同负载基准 | 115 | 待前置 | 三组同负载原始样本齐全，至少一处 I/O 开销可验证下降 |

M2-A 签收要求同一 Windows 构建串联具名配置、两条模型路径、异构工具、重试与跨进程恢复，并对照 RC.5 的请求、事件和性能。真实供应商实测单列授权、模型、时间与结果；缺凭据时登记未测，协议验收用本地 TLS 和真实 aaid 接本地模型完成。

### M2-B · 可交互产品

| 计划 | 前置 | 状态 | 交付验证 |
|---|---|---|---|
| [PLAN-117](../plans/117-native-harness-interactive-cli.md) 交互式 CLI 与共享 Run API | 116 | 待前置 | 真实终端持续对话，恢复、中断、重开正常 |
| [PLAN-118](../plans/118-native-harness-workspace-tools.md) 工作区工具与逐次审批 | 117 | 待前置 | 读、搜、改、命令经过权限检查，取消和拒绝可追踪 |
| [PLAN-119](../plans/119-native-harness-autoui-desktop.md) AutoUI 原生桌面与跨端续跑 | 118 | 待前置 | 真窗收发、审批、取消、重开，与 CLI 共享会话 |

M2-B 签收用同一工作区跑通 CLI 建会话、桌面续跑和审批、关闭后 CLI 再读，核对磁盘记录、实际工作区变化与进程回收。两端都沿用 M2-A 的模型和工具配置。

按 112 → 119 顺序交付。前置指已复审、合入且可复验。后续计划可提前只读核对上游，涉及共享源码、测试夹具与模块规范的修改按表串行。每次落地后复核下一份计划的接口假设，语义变化先修订 Plan。各 Plan 的 T-01 负责定型，阶段状态与实测以计划和交付报告为准。

## M3 · 通用能力与跨平台性能验收

| 候选切片 | 前置 | 完成条件 |
|---|---|---|
| 跨平台工具与扩展分发 | M2 的 Windows 工具与审批 | Linux、macOS 路径和进程回收通过，插件签名、撤销和版本策略可验证 |
| 通用会话能力与插件生态 | M2 | 按需求逐项交付技能、MCP、上下文压缩与 SDK/ACP。加开多 Agent、后台任务等功能时独立测量资源成本 |
| 平台发布与对照 | 至少有对等的 CLI 和原生桌面发行件 | Windows、Linux、macOS 分别验证正常交付与恢复，固定 DSH 和 Pi 版本、同任务场景、独占安装口径与性能阈值，发布可复跑比较收据 |

## M4 · 既有产品切换与 auto-ai 回迁评审

前置为 M3，另需现有用户会话与 agent 消费者兼容清单、回滚穿越验证以及用户批准。先交付并存与兼容读取/迁移，再决定默认入口。用新 Harness 执行 auto-plan 的代表性阶段、取消、审批和恢复路径，记录可复用的 Agent 能力、现有 auto-ai API 消费者和迁移代价，形成 auto-ai 回迁计划。旧版组合按 Musk、auto-ai、auto-lang 的精确提交和产物留档，恢复验证通过后才切换默认发布。M3、M4 条目当前为候选。
