---
plan_id: PLAN-109
status: drafting
feature_name: 原生 Agent 循环与流式模型接口
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-10T18:52:10+08:00
plan_revision: 2
current_step: 0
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

[设计 §3–4](../designs/014-native-harness.md) · [M1 路线](../roadmaps/native-harness.md#m1--windows-原生-headless-闭环) · [DSH loop](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/core/agent-loop/src/agent.ts)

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

- [ ] AC-01 实际 CLI 能用同一模型契约切换脚本化模型和真实 HTTP/SSE 适配器。
- [ ] AC-02 一次工具步骤后真实第二请求从已结算历史重建，模型协议与 CLI 事件相符。
- [ ] AC-03 无效、失败和有界退出的每项负控能区分终态，无重复分派。
- [ ] AC-04 进行中的请求可取消和回收，已提交事实与实时分片有明确边界。

## 8. 执行步骤

计划 worktree `D:/autostack/.wt/musk-109/auto-musk`，分支 `plan-109-dev`。开工时登记任务、派工、前置与 V 编号。Flash 为 DeepSeek Flash，先定型由负责人或资深工程师处理，独立复审使用不同于实施的上下文。

- [ ] T-01 派工=先定型，前置 108 实际入口。负责人将 §5 信封、模型请求、内存 Store 和同一取消入口对应到冻结的实现文件/fixture，发现不一致在 T-02 之前处理（owner_stage: work，V-01–04）。
- [ ] T-02 派工=Flash，前置 T-01。实现脚本化适配器、HTTP/SSE 桥和版本化请求/响应 fixture，验证 UTF-8/CRLF 切分、结束帧和参数合并（owner_stage: work，V-01–03）。
- [ ] T-03 派工=Flash，前置 T-01、T-02 接口。实现 Auto TurnDriver 的准备、结算、限额和取消，绑定 110/111 消费的事件及调用身份（owner_stage: work，V-02–04）。
- [ ] T-04 派工=Flash，前置 T-02、T-03。执行真实 CLI 和四类用例，记录第二次请求、实际取消及产物身份（owner_stage: work，V-01–04）。
- [ ] T-05 派工=独立复审，前置 T-04。复跑完整参数但无 DONE 的负控及真实取消，复查第二次请求并向 110/111 交付冻结提交（owner_stage: review，AC-01–04）。

## 9. 复审记录

- stage: new，PLAN-109 r1，outcome: pass，next: work after PLAN-108。依据设计 §3–4、M1 和 DSH 冻结源码。实现证据待补。
- stage: new，PLAN-109 r2，outcome: pass，next: work T-01 after PLAN-108。依据用户确认的开工审计修复范围、r1 锚定提交 `0914286` 和本次 §5–8。T-01 签收后将 T-02–04 交 Flash。

## 10. 待澄清事项

T-01 负责人核实 108 的实际异步 I/O 入口与受控取消入口。若实现需要改变 §5 的事件或协议语义，先交明确差异和重放样本，经签收后再派发依赖任务。
