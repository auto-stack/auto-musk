---
plan_id: PLAN-109
status: archived
completion_kind: delivered
cleanup_state: cleaned
feature_name: 原生 Agent 循环与流式模型接口
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-11T15:30:00+08:00
plan_revision: 3
current_step: 5
total_steps: 5
supersedes_spec_components: []
new_spec_components:
  - docs/specs/modules/harness-run-loop.md
touched_goals:
  - goal-agent
---

# PLAN-109 · 流式模型与 Agent 循环

## 0. 变更摘要

在已验收的原生入口加入可替换模型提供方、单轮驱动和内存会话。提交模型→工具调用→模型的完整步骤序列，工具暂由宿主内测试实现提供，作为后续 APE 桥接的可观测夹具。

r2 冻结 headless 命令、最小 HTTP/SSE 子集、CLI 事件信封和第二请求样例。T-01 签收后，可把适配器和循环按任务分别交给 Flash。

## 1. 目标

- CLI 一次性提交用户输入，返回文本或版本化 JSONL 事件。
- 通过统一端口运行脚本化模型，以及真实 HTTP 适配器到本地模拟 SSE 服务。
- 可复现地验证正常、分片断流、无效工具消息、超限与取消，且能直接观察请求和事件。

## 2. 架构方案

`musk-next run → Host/TurnDriver → SessionStore(memory) → 投影请求 → ModelProvider → 结算 assistant → 串行工具 → 记录结果 → 下一 step`。循环和状态归 Auto 源所有。HTTP/SSE bridge 接收固定请求和取消令牌，适配器产生统一数据。

## 3. 技术栈

复用 PLAN-108 的 `harness/`、原生构建入口与 profile。计划新增 `harness/src/agent/`、`harness/src/model/`、`harness/src/session/` 的内存实现与 CLI 级本地测试。唯一生产目标协议为一款明确的 OpenAI-compatible streaming 子集。首批验收使用 loopback fixture 经过真实 HTTP 适配器，无外部服务调用。

## 4. 需求分析与背景调查

前置是 PLAN-108 的 AC-01–04 和确切落地提交，确保能编译并正常选择 profile。现有 `auto-ai-agent::Client` 已适配 `auto_ai_client::AiClient`，且旧 Musk 的 ReAct 经该路径。这说明 `aaid` 是后续可验证的桥。首版实现与现有服务独立，允许修改 auto-musk 新包及配套测试。

[设计 §3–4](../../../designs/014-native-harness.md) · [M1 路线](../../../roadmaps/native-harness.md#m1--windows-原生-headless-闭环) · [DSH loop](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/core/agent-loop/src/agent.ts)

## 5. 详细设计

### 命令与事件信封

`musk-next --home <dir> --profile <name> run --json <prompt>` 的 stdout 每行一个 JSON 事件，stderr 承载诊断。有效运行退出 0，输入或配置失败退出 2，提供方/协议/预算失败退出 1，取消退出 130。空白输入返回 `bad_input`，模型请求数为 0。已打开的 turn 必须产生一条 `turn/end`，其中 `data.outcome` 为 `completed`、`failed` 或 `cancelled`。失败的 `data.code` 稳定可断言。

信封为 `{v:1,seq,event,turn,step,data}`。已提交事件的 `seq` 从 1 单调递增，中间无空洞。实时 `assistant/delta` 的 `seq=null`，没有 step 的 turn 事件使用 `step=null`。一次 step 在发送模型请求前持有不可变 provider、模型、schema 与历史位置，并提交足以重建请求的事实。以下样例中第一次模型请求前有且仅有一个用户输入。成功的已提交事件按下列顺序产生。

```text
turn/start → user/message → step/start → request/prepared
→ assistant/message → tool/call → tool/result → step/end
→ step/start → request/prepared → assistant/message → step/end → turn/end
```

例如第 7 行已提交事实应解码为 `{"v":1,"seq":7,"event":"tool/result","turn":1,"step":1,"data":{"call_id":"call-1","name":"probe","content":"{\"text\":\"M1-A\"}"}}`。格式化空白和 JSON 对象字段顺序不作为验收条件。调用身份使用同一会话内的 `turn/step/call_id`。失败的部分 assistant 流可以输出临时增量或记录失败原因，不能作为已完成 assistant 消息或工具结果进入下一请求。

### HTTP/SSE 正例与边界

实测使用 `POST /v1/chat/completions`、`stream:true`、单 choice（`index:0`），fixture 禁用 thinking。只在完整 SSE 事件上解析 UTF-8 和 JSON。接受 LF 和 CRLF，以空行为事件边界，连续 `data:` 行以换行拼接，注释行不生成模型事件。工具分片按 `index` 归并，首片提供非空 `id` 和 `function.name`，后续允许省略或重复相同值。`arguments` 依序拼接，完整 JSON 参数校验通过后才可分派。正常完成须收到 `finish_reason="stop"` 或 `"tool_calls"`，随后收到 `[DONE]`。缺少 `[DONE]` 的 EOF 是 `stream_truncated`，即使已收到完整工具参数。无效帧/冲突分片为 `bad_stream_frame`，不同 index 使用同一 ID 为 `duplicate_tool_call_id`，拼接后的参数不是合法 JSON 对象为 `bad_tool_args`，其他 finish reason 为 `unsupported_finish_reason`。

首个实际请求使用 `model:"fixture-model"`、`messages:[{"role":"user","content":"问候"}]`。工具名为 `probe`，参数 schema 要求唯一字符串字段 `text`。fixture 响应如下。V-02 将相同内容转为 CRLF 后，在中文字符的 UTF-8 字节内、CR/LF 之间及参数片段边界拆开发送。

```text
data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function","function":{"name":"probe","arguments":"{\"text\":\"你"}}]},"finish_reason":null}]}

data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"好\"}"}}]},"finish_reason":"tool_calls"}]}

data: [DONE]

```

确定性工具收到 `{"text":"你好"}`，返回 `{"text":"M1-A"}`。第二个实际 HTTP 请求的 `messages` 必须语义等于下列数组。fixture profile 的系统提示为空。

```json
[
  {"role":"user","content":"问候"},
  {"role":"assistant","content":null,"tool_calls":[{"id":"call-1","type":"function","function":{"name":"probe","arguments":"{\"text\":\"你好\"}"}}]},
  {"role":"tool","tool_call_id":"call-1","content":"{\"text\":\"M1-A\"}"}
]
```

第二响应发送 `{"choices":[{"index":0,"delta":{"content":"完成"},"finish_reason":"stop"}]}` 与 `[DONE]`，最终答案为 `完成`，模型请求数 2，工具执行数 1。首批每 step 一次尝试、工具串行。默认 `max_steps=8`，V-03 用 `max_steps=1` 证明只发第一次请求和对应工具结算，下一请求被拦截并以 `step_limit` 结束。SSE 单帧 64 KiB、工具参数累计 64 KiB、assistant 文本累计 256 KiB，超界 `output_limit`，后续分派次数为 0。

V-04 的活动流在收到首个实时增量后用 fixture 专用控制入口触发与正常退出信号共用的取消令牌。模拟服务在停止前留有迟到帧，触发后 2 秒内观察客户端取消终态和连接释放。断言相同 turn 没有追加成功的 assistant 消息、工具调用或后续模型请求。控制入口限定于验收构建，可替代不稳定的外部控制台事件投递，回执注明实际使用的信号入口。

### 规范增量

| ID | 目标 | 前后行为 | 验收 |
|---|---|---|---|
| SD-01 | `docs/specs/modules/harness-run-loop.md` | 从空启动器到可替换模型、CLI 运行模式和流式契约 | AC-01、02 |
| SD-02 | 同上 | 定义步骤、工具结算、重建模型输入、取消和失败终态 | AC-02、03、04 |

完成后回标 M1，并向 110/111 交付事件 schema、调用身份、取消接口和测试 fixture。

## 6. 测试设计

| 用例 | 入口、检查和反例 | AC / owner_stage |
|---|---|---|
| V-01 | 同一原生产物用脚本化和 loopback HTTP 两个 profile 执行 §5 命令，比较终态、最终文本、两次请求与一次工具调用 | AC-01 / work |
| V-02 | 摄取 §5 正例 SSE 字节切片，比较第二个实际请求的 JSON、13 条已提交事件顺序及实际调用计数 | AC-02 / work |
| V-03 | 用 §5 的错误代码表单独执行空输入、冲突分片、重复 ID、坏参数、无 DONE 的断流、不支持的 finish reason、超字节和到达 step 限额用例。断流用完整工具参数作负控，工具体计数仍为 0 | AC-03 / work |
| V-04 | 用 §5 明确的控制点发取消，验证 130、两秒内连接释放、无成功结算、无后续请求，保留触发点与真实协议记录 | AC-04 / work、review |

用例待执行。编译、链接和测试产物绑定在准备阶段完成。普通测试启动预制 CLI 和 fixture，每个新增用例及包装器在 10 秒内完成。运行记录包含真实二进制路径和 SHA-256、fixture 配置、请求/事件对、逐例时长及退出码。外部服务模型质量由以后真实模型验收。

## 7. 验收标准

- [x] AC-01 实际 CLI 能用同一模型契约切换脚本化模型和真实 HTTP/SSE 适配器。（work：`test_v01_same_contract_script_and_http`）
- [x] AC-02 一次工具步骤后真实第二请求从已结算历史重建，模型协议与 CLI 事件相符。（work：`test_v02_lf_fixture_second_request_and_event_order`、`test_v02_crlf_byte_splits_comments_and_chunked`）
- [x] AC-03 无效、失败和有界退出的每项负控能区分终态，无重复分派。（work：`Negative` 12 例）
- [x] AC-04 进行中的请求可取消和回收，已提交事实与实时分片有明确边界。（work：`test_v04_cancel_releases_the_stream`；终审经外部控制入口复放）

## 8. 执行步骤

计划 worktree `D:/autostack/.wt/musk-109/auto-musk`，分支 `plan-109-dev`。开工时登记任务、派工、前置与 V 编号。Flash 为 DeepSeek Flash，先定型由负责人或资深工程师处理，独立复审使用不同于实施的上下文。

- [x] T-01 派工=先定型，前置 108 实际入口。负责人将 §5 信封、模型请求、内存 Store 和同一取消入口对应到冻结的实现文件/fixture，发现不一致在 T-02 之前处理（owner_stage: work，V-01–04）。
- [x] T-02 派工=Flash，前置 T-01。实现脚本化适配器、HTTP/SSE 桥和版本化请求/响应 fixture，验证 UTF-8/CRLF 切分、结束帧和参数合并（owner_stage: work，V-01–03）。
- [x] T-03 派工=Flash，前置 T-01、T-02 接口。实现 Auto TurnDriver 的准备、结算、限额和取消，绑定 110/111 消费的事件及调用身份（owner_stage: work，V-02–04）。
- [x] T-04 派工=Flash，前置 T-02、T-03。执行真实 CLI 和四类用例，记录第二次请求、实际取消及产物身份（owner_stage: work，V-01–04）。
- [x] T-05 派工=独立复审，前置 T-04。复跑完整参数但无 DONE 的负控及真实取消，复查第二次请求并向 110/111 交付冻结提交（owner_stage: review，AC-01–04）。

## 9. 复审记录

- stage: new，PLAN-109 r1，outcome: pass，next: work after PLAN-108。依据设计 §3–4、M1 和 DSH 冻结源码。实现证据待补。
- stage: new，PLAN-109 r2，outcome: pass，next: work T-01 after PLAN-108。依据用户确认的开工审计修复范围、r1 锚定提交 `0914286` 和本次 §5–8。T-01 签收后将 T-02–04 交 Flash。
- stage: work，PLAN-109 r3，outcome: execution_done，next: review T-05。实现提交 `24e85a5`，worktree `D:/autostack/.wt/musk-109/auto-musk`，分支 `plan-109-dev`，基线 `ef47c0e`。未修改任何依赖仓；Auto `auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`（sha256 `ce22a346…`）、`rustc 1.98.0`；A2R 证明 `engine=a2r, a2r_dispatches=1, legacy_dispatches=0`，17 个模块。§5 的事件与协议语义未变。

**T-01 核实结论（实现落点的等效本地修正，现行契约见 [harness run loop](../../../specs/modules/harness-run-loop.md)）**

- 108 构建链上 Auto 源可用的是 `std.file`、`std.env`、`std.time.sleep_ms`、`std.json.json_str` 与控制台；`std.net` 为 `module-missing`、`std.http` 为 `module-symbol` 缺失，没有线程、异步、文件锁与同步，用户源的 `#[rs]` 内联 Rust 不被 profile 接受（探针：`D:/autostack/plan-artifacts/plan-109/probe2`、`probe4`）。
- 设计 §3 允许 Rust 承载 HTTP I/O，但没有 Auto→Rust 的调用通道。落点：手写 Rust 宿主 I/O 服务（`harness/host/io_service.rs`：loopback HTTP、共享取消令牌、控制台控制信号），Auto 驱动经运行目录内的请求/响应文件与之交换字节（`harness/src/host/bridge.at`）。循环、SSE 解析、事件信封、投影与已提交事实全部在 Auto 源。登记为上游工具链契约缺口。
- 受控取消入口：控制文件 `<run>/ctl/cancel` 与控制台控制信号共用一个令牌；验收使用控制文件，控制台入口只做代码走查。
- 运行时特性（实测，`probe2`）：`char_at` 为顺序扫描（8K 字符 324 ms、32K 字符 6.1 s），`split` 与标准 `json_str` 同为每段线性；`Str::len` 每次计数；列表上限 65 536 个元素；缺省工作预算约 400 万次调用；标准转义器按字符递归，约一千个带转义的字符即溢出 1 MiB 主线程栈。应对：宿主壳把缺省 `A2X_RT_BUDGET` 设为 2^30、Auto 入口跑在 64 MiB 栈的线程上、Windows 定时器分辨率 1 ms；长字符串的切片、无转义字面量和 JSON 转义改为按段 `find` 的线性路径；输出上限在字节层判定。
- 语言面约束（决定模块形态）：带方法的类型不能是 `pub`，私有类型不能出现在 `pub fn` 签名里；结构体按值移动、跨模块不可变借用（`.mut` 在包面之外）；列表是唯一的跨模块可变单元；`list.get(i)` 的结果要先绑定再 `push`；`while true` 循环体不能以 `return` 结尾、其后的语句须可达；空块与丢弃的可变调用结果不可靠。

**实施要点**

- `harness/src/agent/turn.at`（默认循环）、`model/wire.at`（JSON 读取器与分片形状）、`model/stream.at`（SSE 字节切分与累加器）、`model/provider.at`（脚本化与 HTTP 提供方）、`session/memory.at`（内存 Store、先提交后发布、投影）、`tools/probe.at`、`host/run.at`（生命周期）、`host/bridge.at`。`host/fixture.at` 拆出 `start_all`/`stop_all`，`start --once` 行为不变。
- 版本化 fixture `harness/fixtures/plan109/step-{1,2}.sse` 及十六进制副本，准备入口校验一致；`prepare.py` 的来源清单绑定全部新文件。
- 规范增量：`docs/specs/modules/harness-run-loop.md`（SD-01 命令、信封、模型协议；SD-02 步骤、结算、投影、取消），`harness-host.md` 补 `run` 与注册提供者，设计 014 §3 记录平台接缝，路线回标 M1。
- 字节上限按携带相应内容的 SSE 事件的 `data` 字节计（运行时按字符索引，不重算载荷字节），是保守值。

**本会话实际运行的测试**

| 范围 | 结果 | 准备/构建 | 执行 |
|---|---|---|---|
| `python harness/prepare.py`（构建阶段，不计入用例） | 退出 0，`musk-next.exe` sha256 `42282361…ad9ba83`（1 511 424 字节） | 47.2 s | — |
| `python tests/test_109_agent_loop.py`，提交 `24e85a5` 的来源，连续 3 次 | 20/20 OK ×3 | 复用 | 21.5 / 16.5 / 17.0 s |
| `python tests/test_108_native_harness.py`，同一产物 | 18/18 OK | 复用 | 1.4 s |
| 判据灵敏度 | 通过 | 两次额外准备各约 50 s | 改源后不重准备 → 20/20 具名 preparation failure；工具结果突变为 `M1-B` 并重准备 → V-02 两例失败；还原后 20/20 |

新增 20 个用例，全部 ≤10 s。最慢五个：`test_v03_output_limit_assistant_text` 4.106 s、`…text_under_the_limit` 3.005 s、`…single_frame_and_arguments` 2.518 s、`test_v03_unsupported_finish_reason` 2.440 s、`…under_the_frame_limit` 1.617 s；其余 ≤0.69 s，`test_v04_cancel_releases_the_stream` 0.10 s。各用例断言的是行为与判据（第二请求的 messages 与 §5 样例语义相等、服务端实际收到的请求等于已提交的 `request/prepared`、取消后 2 s 内连接释放且无已提交 assistant 消息），不只是用例名。

保留的失败记录：文本上限用例最初用 270×1000 与 1000×256 字节的帧，单例 10.7 s 超门限；拆成四个用例并改为 60×4500 后最大 4.1 s。带 60 000 字符转义参数的用例在修复线程栈前以 0xC00000FD 崩溃，改为 4 000 字符并修复后通过。

**V-02 抓到并修复的缺陷**：`http_poll` 在没有新分片的轮询里保留了上一次的 `bytes`，驱动把同一分片重复喂给解析器；无延迟的用例恰好没有触发，带 20 ms 间隔的 CRLF/分片用例稳定复现。修复后每次轮询先清空字节。

**剩余限制（见规范“已知限制”）**

- 带转义的长字面量仍逐字符解码：4 000 字符约 0.7 s，20 000 字符约 13.6 s。
- 传输每个分片是一次文件发布（约 1 ms）；256 KiB 文本上限的判定约 3–4 s。
- 只有 loopback HTTP/1.1，没有 TLS、代理、重试和真实供应商验收。
- 控制台控制信号入口没有运行时用例。
- 待 review/merge 的门：T-05 独立复审（重放完整参数但无 DONE 的负控与真实取消，复查第二请求）；合入后归档并清理 worktree。
- stage: review，PLAN-109 r3（终审），outcome: needs_fix，next: 修复轮 1。reviewed_commit `24e85a5`（复审提交 `9a904e8`，仅文档）。独立终审 agent 在分离上下文执行：AC-01–04 的证据全部亲手复验，T-05 的三项复放通过，20 个用例 4 轮全绿（最慢 4.719 s）；自设反例抓到 F-1（S2，chunked 块跨 socket 读丢字节）、F-2（S3，规范“finish 之后”含 `[DONE]` 之后）、F-3（S4，`--max-steps ""`）。见[终审记录](../../../reviews/109-native-harness-agent-loop.md)。
- stage: work（修复轮 1），PLAN-109 r3，outcome: execution_done，next: review。提交 `c1212cb`：解码器改为跨读保留状态；`[DONE]` 之后的帧按规范缩句忽略；空 `--max-steps` 值报 `bad_args`。修复中另发现并修掉一个原实现缺陷：等响应头时把 25 ms 读超时当成 I/O 错误，对端稍慢即 `stream_io_error`（有负载时 3–4 个用例稳定失败）。
- stage: review（修复轮 1 复审），PLAN-109 r3，outcome: needs_fix，next: 修复轮 2。reviewed_commit `c1212cb`（复审提交 `ba03349`，仅文档）。CE-F、F-2、F-3 收口；R1-F-A（S2）——解码器不递减块内剩余字节，跨读的块吞并后续分帧与下一块，已提交的大块用例对该错误不敏感；R1-F-B——一次 `stream_truncated` 未复现的观察；R1-F-C——规范缺 `stream_io_error`。
- stage: work（修复轮 2），PLAN-109 r3，outcome: execution_done，next: review。提交 `f95eadd`：按剩余字节数截取；用例改为大块之后 10 ms 再发独立结束帧的敏感形状（两种编码）；规范补 `stream_io_error` 与 trailer 说明；文件发布失败时重试，不再静默丢分片（R1-F-B 的候选机制，未证实）。
- stage: review（修复轮 2 复审，末轮），PLAN-109 r3，outcome: pass，next: merge。reviewed_commit `f95eadd`（复审提交 `aade53e`，仅文档）。R1-F-A 字节精确收口（R2-11/12/3、CE-F 及三个连续块各差 1 字节等新对抗例），旧产物红、新产物绿；`test_109` 21/21 OK ×4（最慢 4.230 s）、`test_108` 18/18 OK（1.439 s）。随 pass 记录的非阻塞限制：R1-F-B 的一次性截断未解释未复现；发布永久失败仍静默放弃；`.end` 原因相对进程结束有竞态（只影响原因文本）。
- stage: merge，PLAN-109 r3，checkpoint: landed + canonical_verified。rebase 前后 `wt-guard` 均 clean；`git rebase main` 后 `git range-diff` 六个补丁逐条等价（`24e85a5→62e1bdb`、`9a904e8→75a03ab`、`c1212cb→57b3f57`、`ba03349→a28ac06`、`f95eadd→ca63aa5`、`aade53e→ce2f7cf`）；`git merge --ff-only plan-109-dev` 快进落地到 `ce2f7cf`（交付提交 `62e1bdb`、修复 `57b3f57`、`ca63aa5`）。落地后的 `harness/` 与 `f95eadd` 逐字节相同，落地树上复跑 `test_109` 21/21 OK（17.460 s）、`test_108` 18/18 OK（1.397 s）。规范 `harness-run-loop.md`、`harness-host.md`、设计 014 与路线行即冻结的文档增量，无额外改动。
- stage: merge，PLAN-109 r3，checkpoint: cleaned（delivered）。`plan-109-dev` 已确认为主分支祖先后删除；worktree `D:/autostack/.wt/musk-109/auto-musk` 移除前 `wt-guard` clean，树内只剩测试运行留下的 Python 缓存；组目录已空并删除；暂存区 `D:/autostack/plan-artifacts/plan-109`（1 753 个文件，约 22 MiB，全部为本计划会话产生）在证据折叠进本文件、复审记录与交付报告后整目录删除，并登记到保留登记表。无持有项。

## 10. 待澄清事项

T-01 负责人核实 108 的实际异步 I/O 入口与受控取消入口。若实现需要改变 §5 的事件或协议语义，先交明确差异和重放样本，经签收后再派发依赖任务。
