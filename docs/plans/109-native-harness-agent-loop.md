---
plan_id: PLAN-109
status: drafting
feature_name: 原生 Agent 循环与流式模型接口
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-10
plan_revision: 1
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

命令候选 `musk-next --home <dir> --profile <name> run --json <prompt>`。stdout 为单一 JSONL 信封，stderr 为诊断，无模型请求的空输入退出失败。有效输入建立 turn，step 绑定 provider、模型、schema 和上下文位置，提交输入事实后再发送请求。结束时总能观察对应 terminal 事件或清晰退出错误。

模型 adapter 只接受完整 SSE 消息边界，按索引归并已分片的工具调用和参数。完整校验后提交 assistant message，再以稳定 call ID 记录工具调用与结果。重复 ID 或结构非法在分派前拒绝。工具结果进入下一次模型请求的历史。没有工具或需要继续的输入时结束。首批一次尝试、串行工具、有限 step 数和输出上限，配置约束及默认值在 T-03 记录。取消回收活动请求，迟到增量不再派生持久事实，断流或解析失败不升级成 assistant 最终消息。

### 规范增量

| ID | 目标 | 前后行为 | 验收 |
|---|---|---|---|
| SD-01 | `docs/specs/modules/harness-run-loop.md` | 从空启动器到可替换模型、CLI 运行模式和流式契约 | AC-01、02 |
| SD-02 | 同上 | 定义步骤、工具结算、重建模型输入、取消和失败终态 | AC-02、03、04 |

完成后回标 M1，并向 110/111 交付事件 schema、调用身份、取消接口和测试 fixture。

## 6. 测试设计

| 用例 | 入口、检查和反例 | AC / owner_stage |
|---|---|---|
| V-01 | 同一个原生产物用两个 profile 跑 `run --json`。一个是确定性进程内模型，一个经 loopback HTTP SSE，检查固定 prompt 的最终文本和结构化退出 | AC-01 / work |
| V-02 | 本地 SSE fixture 故意跨网络分片拆开多字节 UTF-8、帧换行和工具参数。工具 fixture 返回固定值，捕获第二次真实请求，断言前一条 assistant 调用和唯一匹配的 tool result、事件序位 | AC-02 / work |
| V-03 | 空输入、重复调用 ID、畸形参数帧、断流、到达 step 限额分别给出预期错误。使用 fixture 调用计数与事件比较。断流后工具体次数为零 | AC-03 / work |
| V-04 | 在服务端确认客户端已接收首个增量且请求仍阻塞后触发取消，由受控 CLI 测试入口或平台信号传递。收到取消终态，连接有限时内释放，晚发帧不会形成已提交结果 | AC-04 / work、review |

用例未执行。测试运行记录真实二进制位置、fixture 配置、请求/事件对和退出码。外部服务模型质量不由这些测试覆盖。

## 7. 验收标准

- [ ] AC-01 实际 CLI 能用同一模型契约切换脚本化模型和真实 HTTP/SSE 适配器。
- [ ] AC-02 一次工具步骤后真实第二请求从已结算历史重建，模型协议与 CLI 事件相符。
- [ ] AC-03 无效、失败和有界退出的每项负控能区分终态，无重复分派。
- [ ] AC-04 进行中的请求可取消和回收，已提交事实与实时分片有明确边界。

## 8. 执行步骤

计划 worktree `D:/autostack/.wt/musk-109/auto-musk`，分支 `plan-109-dev`。工作开始时登记 T-01–T-05。

- [ ] T-01 在 108 的实际模块安排内冻结 ModelProvider、事件信封、内存 SessionStore 和调用身份（owner_stage: work，V-01–04）。
- [ ] T-02 实现脚本化适配器、HTTP/SSE 桥与受控 fixture，验证正常、异常帧和请求标识（owner_stage: work，V-01–03）。
- [ ] T-03 实现 Auto TurnDriver 的准备、结算、限额和取消，冻结下游会话及工具边界（owner_stage: work，V-02–04）。
- [ ] T-04 由真实 CLI 复现全部用例，检查分片和第二次请求，提交可重放入口及证据（owner_stage: work，V-01–04）。
- [ ] T-05 对受控流和负控独立复验，向 110/111 交付版本化边界及冻结提交（owner_stage: review，AC-01–04）。

## 9. 复审记录

- stage: new，PLAN-109 r1，outcome: pass，next: work after PLAN-108。依据设计 §3–4、M1 和 DSH 冻结源码。实现证据待补。

## 10. 待澄清事项

由 work 在 T-01 核实 108 的实际异步 I/O 边界。循环需要的取消与有界流行为保持验收。出现受支持能力缺口时提交最小反例及拟议桥接，供下游明确依赖。
