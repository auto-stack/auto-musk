# 014 · Auto Musk 原生通用 Harness

> 2026-12-13。用户已确认产品方向、DSH 为主要架构参考、Pi 为辅助参考、先在 auto-musk 实现和验证。本文的版本边界、接口和性能门槛为本轮设计基线，其中标注为候选或待验证的条目由路线上的对应计划定型。交付状态以[路线](../roadmaps/native-harness.md)为准。

## 1. 产品目标与现行基线

Auto Musk 面向通用 Agent 工作负载，提供跨平台的原生 CLI 与 AutoUI 桌面宿主。两端共享会话语义、运行循环、模型与工具接口。用户可以选择轻量默认配置，再按需安装或替换能力。对手基线采用同功能任务的启动、内存、磁盘和长会话恢复数据。

调研基线为 auto-musk `1ab31bbf9f5c6f72f88f7a4117d1321bda54fd36`、auto-ai `b6417a8418fcc75d0f0f25ff9705c4b2b5821b55`、auto-lang `2e94fabda8ed05331c3686f099432d7745a72d17`、auto-ui `ab552bd9ea2668feec63860c09cb552708fd131c`。这些是走读坐标。实际实施与测试记录所用工具链、依赖提交和构建产物身份。

- 当前 `musk run/chat/serve` 仍由 `backend/crates/musk`、`auto-ai-agent` 和 `aaid` 提供。现有 Axum/SSE、会话及 Plan 路径继续通过该入口工作。旧规格中的 AutoVM HTTP 后端描述属于历史，当前 CLI 对 `MUSK_BACKEND=vm` 明确报退役。 [CLI 源码](../../backend/crates/musk/src/main.rs) · [构建依赖](../../backend/crates/musk/Cargo.toml)
- 当前 auto-plan 的七个技能已归 auto-ai，旧版 Musk 仍运行 Plan 审批、阶段状态与 Relay。首批新内核以通用运行契约承接工作流验证。 [旧运行契约](../specs/modules/plan-flow.md) · [旧执行绑定](../specs/modules/plan-execution-contract.md)
- 首批使用独立 `harness/` 包和候选开发命令 `musk-next`。legacy 二进制、配置目录、数据、发布入口继续服务。切换入口和历史数据迁移各有独立验收。

## 2. 上游冻结与源码对照

**主参考为 `dsh-v0.2.2-rc.5`，提交 `9c2670d3bce5275e0d1610272958121af87787bb`，2026-11-18。** 本地 `D:/github/deepseek-harness` 的标签与官方远端相符。2026-12-10 核对的更新标签为 `dsh-v0.2.3-alpha.4`，提交 `da0d9842537f4ce472691d53ad9467eaa5a0b0a8`，2026-12-05。选择最近的 RC 可同时冻结 headless、桌面和会话格式。alpha 中的变化可作为后续独立评估输入。两者都是预发行版本。 [RC 发行页](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.2-rc.5) · [Alpha 发行页](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.3-alpha.4)

本地对比确认 alpha 已改动 CLI 启动与 profile、headless runner、Agent 循环及 Session 类型。升级参考版本时重跑这五条行为链，并分别记录语义变化与代码整理。 [标签差异](https://github.com/deepseek-ai/deepseek-harness/compare/dsh-v0.2.2-rc.5...dsh-v0.2.3-alpha.4)

以下路径通过固定 Git 对象的代码、配置及文档交叉核对。DSH 运行时和性能基准尚待按路线执行。第三列描述 Musk 的实现取舍。

| 能力 | RC.5 的实现和可复查依据 | Musk 的边界 |
|---|---|---|
| 启动和组装 | `runCli → runProfile → loadProfile/composeEntries`。RC 有 base、headless、web、SDK、ACP 及独立 sdk-minimal 组合。配置层按标识替换条目。 [启动源码](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/apps/cli/src/profile-boot.ts) · [组装源码](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/boot/app-boot/src/profile.ts) | 保留具名 profile、版本化能力接口、预解析和逆序释放。用静态服务表、显式 Atom 覆盖和 APE 管理外部包。 |
| 轮次与流 | `ReactLoopAgent` 领取输入、准备请求、读取会话投影、提交 assistant message 或 attempt、结算工具，再关闭 step/turn。实时 token 使用单独的流。 [生命周期](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/docs/agent-lifecycle.zh.md) · [循环源码](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/core/agent-loop/src/agent.ts) | 保留 turn、step、调用结算与取消所有权。首版单驱动、串行调用、显式轮次上限。 |
| 模型能力 | 通用流和消息类型在 `llm/llm`，模型请求和 DeepSeek 编解码在单独适配器。 [流类型](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/llm/llm/src/types.ts) · [适配器](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/llm/llm-deepseek/src/adapter.ts) | 先验证脚本化模型和一条直连兼容流。后续以独立适配器接通 `aaid`。 |
| 工具 | `tools/pipeline.ts` 负责调用前策略、不可越过的守卫、执行与结果规范化。调用先记录，批次释放后模型读取结果。 [执行源码](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/core/tools/src/pipeline.ts) · [流水线说明](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/docs/tool-execution-pipeline.zh.md) | 用 APE 注册工具，宿主持有准入、参数验证、预算、调用关联和日志提交边界。 |
| 会话与投影 | `SessionStore`、顺序日志与请求投影分离。RC.5 写入器是格式 V4。JSONL provider 包含 lease、代际选择和迁移校验。 [会话源码](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/core/session/src/index.ts) · [格式版本](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/core/session/src/types.ts#L90) · [JSONL 后端](https://github.com/deepseek-ai/deepseek-harness/tree/dsh-v0.2.2-rc.5/packages/session/session-persistence-jsonl) | 采用自身 v1 日志、严格回放、稳定提交边界和单写者。旧 Musk 和 DSH 格式将来通过具名导入评估。 |
| CLI 和桌面 | headless 直接通过 Agent/Session 运行一次任务，无服务端口。桌面通过 Electron、Desktop Host 和 Web 应用承载同一套 runtime。 [Headless](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/bundle/headless/README.md) · [Desktop Host](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/apps/desktop-host/src/index.ts) | 先交付单进程 headless。AutoUI 桌面通过本地接口消费同一会话，网络和 IPC 仅在有产品需求时作为外壳加入。 |
| 扩展业务 | SDK、ACP、MCP、压缩、团队和工作流均有单独包和组合。 [架构与能力图](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/docs/architecture.zh.md) | 通用能力逐项纳入路线。AutoOS 工作流作为外层使用方。 |

Pi 用于参考简洁的运行循环、终端交互和部署开销。针对并发、事件持久化和插件安全，Musk 以这里的宿主契约为准。 [Pi Agent Loop](https://github.com/earendil-works/pi/blob/main/packages/agent/src/agent-loop.ts)

参考实现取架构与可观察行为，以 Auto 源码重新实现。提交若引入上游实现、测试数据或资源，应登记出处并保留适用许可。桌面造型与交互使用 AutoUI 和 Musk 自己的设计。 [DSH 许可](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/LICENSE)

## 3. 原生内核与能力组装

```text
CLI / AutoUI 桌面 / 后续嵌入端
              │ Run API：创建、提交、取消、读取事件
              ▼
      Runtime Host + Profile ────── APE 宿主
              │                        │
      TurnDriver（默认循环） ─── ToolRegistry / ToolExecutor
              │                        │
       ModelProvider             工具贡献与权限
              │
       SessionStore → 已提交事件 → 模型请求 / 转录 / 状态投影
```

| 服务 | 接口约束 | 首批默认实现 |
|---|---|---|
| Host / Profile | 解析配置、验证依赖图、持有服务生命周期、关闭时回收所拥有的任务和资源 | 静态注册、单进程。缺失、版本不匹配、重复 ID、循环依赖在激活前拒绝 |
| TurnDriver | 每会话单写者。输入、停止、恢复和事件发布具有显式边界 | Auto 默认循环，内存事件路径先于磁盘后端。host 的取消和权限合同始终适用 |
| ModelProvider | 接收不可变请求和取消令牌，产出有序归一化增量与终态 | 脚本化模型、一个兼容 HTTP/SSE 适配器 |
| SessionStore | 创建、打开、读事件、追加、同步、释放写租约和读元数据 | 内存 Store、版本化 JSONL Store |
| ToolRegistry / ToolExecutor | 声明 schema，冻结 step 可见贡献，调用前复查授权并关联结算 | 一种纯计算工具点，通过 APE 实例化 |

默认 profile 先解析发行内置、再解析具名用户 profile，最后读取显式 overlay。候选首版使用 Atom 静态数据，按稳定 ID 整条替换，拒绝重复同层条目及未知必需字段。Profile 只引用已注册或已授权的能力。工作区内容、模型输出和工具结果均不能改变加载路径、授予权限或替换 host 的安全策略。诊断能够输出经脱敏的有效组合及来源。

能力在首次使用前按依赖序准备。一项准备失败只回收已成功启动的依赖，关闭顺序相反。运行快照绑定精确实现与版本。同进程换配置为新的运行快照，首版使用新进程读取更新的 profile。在线热替换由后续计划确定安全点。

计划路径以 Auto `.at` 为源，优先验证 Auto → Rust 生成与原生链接。Rust 只承载需要的 I/O、平台锁、HTTP、消息编解码与 APE 桥接。编译器具体入口、现行 stdlib 能力和支持目标由 PLAN-108 的实际独立产物定型。代码生成物可重新产生，真实的 Agent 状态机和配置选择在 Auto 源中定义。

PLAN-108 定型的实际入口：`python harness/prepare.py` 运行 `auto rust src/main.at`（`AUTO_ACE_RUST=ace`，多模块 A2R 包车道，入口所在目录为工程根，模块 id 取自相对路径），生成 `rust/src/{main.rs,generated.rs,a2x_runtime.rs}`；随后 `rustc --edition 2021 host/main.rs` 直接链接成独立的 `musk-next.exe`，无 Cargo 工作区和外部 crate。Auto 源通过 `std.process`、`std.file`、`std.env`、`std.json` 使用生成的平台运行时，手写 Rust 只有退出码壳。后继计划沿用这条构建链，现行命令与 profile 契约见 [harness host 规范](../specs/modules/harness-host.md)。

PLAN-109 定型的平台接缝：该链上 Auto 源可用的是文件、环境、时钟、控制台和基础 JSON；`std.net` 未装配、`std.http` 符号缺失，没有线程、文件锁与同步，用户源的内联 Rust 也不被 profile 接受。HTTP 传输与取消令牌因此由手写 Rust 的宿主 I/O 服务承载，Auto 驱动通过运行目录内的请求/响应文件与之交换字节；循环、协议、事件和已提交事实仍全部在 Auto 源。Auto→Rust 链路公开这些能力后，应以直接绑定替换该接缝。实测的运行时特性（按字符索引是顺序扫描、工作预算与线程栈）和现行契约见 [harness run loop 规范](../specs/modules/harness-run-loop.md)。

## 4. 轮次、会话与恢复

1. `Turn` 对应一次接纳的用户输入，包含一个或多个 `Step`。`Step` 对应已准备的模型请求及其工具结果。首版每步一次模型尝试，超限或失败以明确终态结束。
2. 请求开始前冻结模型、系统提示、工具 schema 和会话位置，提交能重建模型输入的事实。请求投影按已提交顺序确定性生成。分片可用于即时渲染，部分 assistant 或 tool-call JSON 需完整结算才进入模型历史。
3. 每个 tool-call 以会话、步、调用 ID 关联。提交调用意图后才允许调用。结果提交后才可进入后一请求。未知工具、参数非法、审批/预算拒绝、取消均转换为稳定结果或轮次终态，模型与 CLI 能区分。首版串行遍历同一步的调用，重复 ID 在执行前拒绝。
4. 失败的模型尝试可记终态原因及有限诊断。已关联退出或取消的旧流关闭，迟到分片不推进日志和请求。用户文本、工具参数和结果均经过边界检查。凭据和原始 Authorization 从事件、诊断和性能工件中排除。

磁盘格式为独立 Musk v1。带格式头的按行追加日志是会话事实源，记录 `session_id`、工作区身份和递增序号。头部元数据读取与完整回放分开。CLI JSON 流使用稳定信封，临时增量与已提交事件可区分。日志写入或同步失败将当前驱动置为不可继续提交，失败结果可诊断。对其首版承诺以进程终止测试验证。断电耐久性需按发布平台的文件系统验证。

恢复采用 OS 托管的独占写租约，避免进程被终止后凭残留锁文件误判。首版完整只读回放持共享租约，活动写者期间返回忙，轻量列表可读不可变头部。未知版本、完整行损坏、顺序断裂、工作区不符、活动写者均显式拒绝。完整、连续且校验有效的行可能在进程终止前已可恢复，即使调用者尚未收到提交确认。尾部无换行的半条记录允许只读忽略，持独占租约的写恢复只修复可证明的未提交尾部。已提交的工具结果沿用。有调用意图但无结果时，以“执行结果未知”收口并保留证据，恢复代码不再次分派该调用。后续压缩、索引和格式迁移须保持相同的投影和恢复语义。

PLAN-110 定型的实现锚点：帧校验、CRC-32C、OS 租约与写 + 同序同步由手写 Rust 的会话日志服务承载，与 109 的宿主 I/O 服务共用同一条运行目录文件接缝；Auto 驱动的装载、恢复与停点接线都在 Auto 源。现行命令、格式与恢复契约见 [harness session store 规范](../specs/modules/harness-session-store.md)。

## 5. APE 承接 DSH 扩展能力

当前 APE 提供 `ApeHostSdk`、`ExtensionRegistry`、`PackageStore`、`.apepkg`、授权和撤销，宿主按扩展点决定输入、输出和载荷。auto-lang 已有 `compile_text_str_abc` 及内部 `TextStrCodeProvider` 的 `str → str` 通路，验证器限制 profile、导入、全局和初始化。Musk 消费独立宿主需要实际验证公开接线。内部函数可用性不等同于公开 API。

首个候选扩展点 `harness.tool/v1` 只提供纯计算。Musk 声明稳定工具标识和 schema，复用 APE 已安装目录、版本与授权。在模型 step 抽取工具 schema 时冻结贡献身份和输入形状，在分派前复查当前授权。候选 ABI 为有界 UTF-8 JSON 经 `main(input str) str` 传递，宿主检查 schema、字节、结果结构、取消和 AV 预算。第一包及替代包均以真实 Auto → ABC 产生，并证明可通过安装包和 profile 替换。包中无 host imports，进程、文件、网络和密钥能力在该点不可达。

先从公开 SDK、已有纯计算路径或者可验证的窄桥实现。若公开入口缺口需要 auto-lang 公布新 API，PLAN-111 先交可复现收据与最小请求，由上游立项后再闭合该计划。APE 的更新、签名市场、脚本、进程、MCP、桌面扩展与在线热换按各自风险进入后续路线。单靠安装或显示 schema 无法证明工具运行。

PLAN-111 定型的实现锚点：公开入口缺口已由上游 auto-lang PLAN-1333 闭合——`harness.tool/v1` 并入声明白名单与命令类准入，准入按不透明 ABC 候选放行、入口签名校验显式延后，执行与预算归属宿主。Musk 的消费形态是独立进程侧车 `musk-ape-tools`（宿主构建链无 Cargo、不能链接 auto-ape；侧车按探针的路径钉规则依赖主检出的公开 crate），宿主壳按需拉起并以 kill-on-close 回收，Auto 驱动经运行目录文件协议取步快照与分派；步快照、复查、预算、结算与恢复契约见 [harness ape tools 规范](../specs/modules/harness-ape-tools.md)。

| DSH 角色 | Musk 对应物 |
|---|---|
| Service Definition / Provider / Consumer | Auto 接口 / 默认原生实现或受检扩展 / CLI、桌面与循环 |
| Profile / bundle / patch | 具名 Atom profile / 默认能力组合与 APE 包 / 显式 overlay |
| Scope / effect disposal | host/session/step 生命周期、按代次持有的注册与租约 |
| Session / agent / capability events | 持久事实 / 活动运行事件 / 宿主能力策略观察 |

## 6. 产品分流与性能验收

- **CLI。** 同一运行库通过一次性命令和 JSONL 事件暴露给用户或脚本。空输入和错误不启动模型。默认前台进程结束后回收子任务。首版无需监听端口、Node、Electron 或本机常驻 `aaid`。
- **桌面。** 后续以 AutoUI 原生壳调用同一 Run API。持续流通过有界队列消费，以提交序号消除重复，视图断连后从会话读侧重建。工作线程处理模型和日志，渲染线程消费投影。Windows、Linux、macOS 的实际安装、启动和关闭分别验收。
- **性能。** 用相同模型 fixture、提示词、工具数和输出大小对照 RC.5 headless、固定版本 Pi 和 Musk CLI。桌面对照同类 DSH 桌面。记录发布包、独占安装占用、共享依赖占用、工作集口径、测试机器和各产物版本。在每平台分别报告到就绪及首事件的 p50/p95、桌面空闲进程树内存、工具负载峰值、安装后磁盘字节、长会话恢复时间和日志字节。测试工具统计子进程并另列服务端 fixture，占用可追溯。长会话使用同一语义工作量，记录多轮和增量日志的差异。正式比较应固定缓存口径和采样时点，交替运行各对照组，保存原始样本。
- **候选发布门槛。** 发布验证前锁定平台、工作负载和阈值。建议 CLI 相对两条兼容基线、桌面相对 DSH 桌面，冷启动 p95、空闲适用/峰值内存和完整独占安装体积的目标比值均不高于 0.75，长会话恢复不退化。待首批实测后再确认门槛。这些是候选目标，尚无 Musk 性能结论。 [DSH 长会话基准](https://github.com/deepseek-ai/deepseek-harness/tree/dsh-v0.2.2-rc.5/benchmarks/agent-continuation)

## 6.1 M2 的源码对照与兼容边界

2026-12-13 确认先通用化内核，再交付两种交互端。下列是 [M2 路线](../roadmaps/native-harness.md#m2) 的目标设计，当前行为仍以 §3–5 与已交付模块规范为准。首轮使用 Windows x64 和 §2 固定 RC。Pi 只作辅助参考。

**移植方法。** 每份 Plan 按文件和符号把 DSH 的生产者、消费者映射到 Auto。按可观察行为标明完整复刻、部分复刻、自主替代或暂缓，并给出差异原因。完整复刻的目标需要两端运行相同语义输入，不能由类名或静态阅读推断。比较时保留请求顺序、消息及工具参数、调用与结果的对应、终态和恢复后的下一请求。动态 ID 按首次出现建立双射，只剔除时间、随机路径等非语义值。实时片段可合并为有序文本，持久事件另比。平台专属路径用本机正反例验证。报告列出上游命令、环境、原始证据摘要和未测项。DSH 只作开发期对照。

**服务与模型。** 注册表以具名 provider、角色和接口版本约束组装。服务实例由宿主持有，step 借用只读快照。模型适配器负责供应商请求、增量、终态、错误与用量的转换，直连和 aaid 各自编码。循环只读归一化结果。凭据在传输层按引用解析，日志、测试录制和子进程参数中只允许非敏感配置。

**工具与循环。** 同一份贡献快照生成模型 schema 并选择执行者，调用前再次检查实际权限与身份。APE 纯计算与有外部影响的宿主工具分权。每个 session 一名写者，先持久化调用意图后执行。默认保留 M1 单次尝试和串行语义，显式策略开启重试与有界并发。单一提交者按声明顺序发布结果。中断恢复只使用已提交事实，结果未知的调用禁止自动补执行。交互端按会话、轮次、调用和参数确认一次授权。

**共享运行接口。** CLI 与 AutoUI 共用同一 Auto 实现的会话列表、创建、续跑、事件订阅、干预、取消、确认及关闭。控制权属于发起运行的宿主。视图重连从已提交序号补读，流式预览不写入会话。新功能显式开启，既有 profile、M1 JSONL、会话和旧版命令保留各自入口。若新增事实超出 v1 可安全读取的范围，先定型版本门禁、双读、旧写者拒绝和崩溃恢复，再启用新写入。

**性能取证。** M1 的约 14 MB 测量使用无工具 profile。M2 分别量无工具、真实工具和历史续跑，计入侧车。对照三组为优化前 Musk、优化后 Musk 与固定 DSH。把接缝操作数、CPU、工作集、时延和安装字节分列。M2 要求实际同负载数据和可复现的优化，§6 的跨平台候选阈值仍由 M3 评审。

## 7. 项目边界、切换和回迁

auto-musk 先拥有并验证通用运行时。auto-ai 保持统一模型网关和当前公开客户端，继续承载 auto-plan。新 Musk 的直连适配器只负责最小请求路径。`aaid` 适配器沿现有客户端协议接入，后续可在 auto-ai 抽出双方需要的 provider 编解码。在相同模型接口上走通两条路径后，再决定复用代码的位置。

新旧版使用各自的 session 根与标识。CLI、桌面、现有工作流和性能基线均通过验证后，才评审回迁哪些通用 Agent 能力到 auto-ai，以及如何兼容现有 `auto-ai-agent` 消费者。入口切换、旧数据导入、legacy 发布引用和 auto-plan 执行器迁移单独验收，确保降级可重新启动旧组合。阻塞交付的编译器、APE 和桌面适配缺口按记录的实际诊断归到对应上游。
