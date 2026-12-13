---
plan_id: PLAN-115
status: archived
completion_kind: cancelled
feature_name: Agent 循环、重试与并发结算
author: [Codex]
created_at: 2026-12-13
updated_at: 2026-12-13
plan_revision: 1
current_step: 0
total_steps: 7
supersedes_spec_components:
  - docs/specs/modules/harness-run-loop.md
  - docs/specs/modules/harness-session-store.md
  - docs/specs/modules/harness-ape-tools.md
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-115 · Agent 循环、重试与并发结算

> **已取消 · 2026-12-13**　原型路线终止，未进入实施。下文是撤销前的草案，仅供追溯。新路线见[源码移植路线](../../../roadmaps/native-harness.md)。

## 0. 变更摘要

M2-A，前置 PLAN-114。让模型瞬态失败可追踪地重试，让纯工具可并行、用户能在运行中补充指令，保持会话单写与中断可恢复。

## 1. 目标

- 重试次数、消息和用量有可重建的记录（AC-01）。
- 真实并行有上限，取消与干预边界确定（AC-02）。
- 兼容读写和强杀恢复均无多余工具效果（AC-03）。

## 2. 架构方案

turn → step → 冻结请求 → attempt 序列 → assistant 结算 → 有界工具批次 → 追加输入 → 下一 step。相对路径以仓库根为准，Auto 模块简写相对 `harness/src/`。

## 3. 技术栈

Windows x64，Auto → Rust 原生构建，Python 进程级验收。Auto 持有调度和日志语义，平台层负责并发 I/O。

## 4. 需求分析与背景调查

[设计 014 §2–6.1](../../../designs/014-native-harness.md) · [M2-A 路线](../../../roadmaps/native-harness.md#m2) · [run-loop](../../../specs/modules/harness-run-loop.md) · [session-store](../../../specs/modules/harness-session-store.md) · [ape-tools](../../../specs/modules/harness-ape-tools.md)

调研基线为 auto-musk `52a442d`。harness/src/agent/turn.at 的 run_turn 每步一次请求、串行分派。session/memory.at 的 recover 依 turn/step/call_id 配对。111 接受重复 id，真实执行可能发生两次。110 只把无结果的已提交调用恢复为未知。新增策略须避免混淆同名调用。

用户已确认按源码对照制定第二批计划。本文为 r1 草案，§5 的新增参数与阈值为拟定方案。实施范围限 auto-musk 的独立 harness、测试及相关规范。外部仓库作只读依赖，旧版发布切换归 M4。进入 work 前核对 PLAN-114 的落地哈希和 §5 依赖；本批此前计划的新增接口均为预期形态。

### DSH 源码映射与行为兼容矩阵

固定 `dsh-v0.2.2-rc.5`（`9c2670d3`）。下表是目标与差异决策，实测结论填入 §9。

| DSH 路径与符号 | Musk 落点 | 目标 | 取舍 |
|---|---|---|---|
| `packages/core/agent-loop/src/agent.ts` · `ReactLoopAgent.prepareRequest / steer` | agent/turn.at · run_turn 与 agent/schedule.at（新增） | 部分复刻 | 按步消费干预，暂缓子 Agent 与后台队列 |
| `packages/core/tools/src/executor.ts` · `ToolBatchInput / ToolBatchExecutionError` | tools/registry.at（114）和 session/memory.at · recover | 自主替代 | 用单写者和稳定序号处理乱序完成及强杀 |

## 5. 详细设计

1. M1 默认 max_attempts=1、max_parallel_tools=1。增强模式显式启用，验收值均为 2。尝试从 1 计，step 只计一次。测试策略由 profile 的模型服务 settings 提供，max_attempts 与 max_parallel_tools 只接受正整数，超过 T-01 核准上限在激活前拒绝。每次发送前持久化 request/prepared，失败落 assistant/attempt（attempt、code、可重试标志、可得用量），成功仅一份 assistant/message。requests 计实际准备次数，usage 按尝试累加且标明缺失。

2. 仅 113 标为暂时且尚未发布正文或工具片段时可按上限重试，退避可取消。复用冻结请求，不在重试间注入指令。认证、协议错误、用户取消、日志失败直接停止。失败尝试和预览不进 messages。

3. 只并发注册为纯且执行隔离的工具。按声明序分配索引并提交 tool/call，再放行对应执行。工作者只返回结果，单写者依索引提交，整批关闭才可发下一请求。增强模式持久化 (turn,step,index,call_id)，重复 id 按索引区分。并发上限按实际执行槽位限制。写操作串行。

4. 干预按控制序号入队，下一次构造请求前按序提交为用户消息，已冻结的请求不变。没有下一步时回报未消费。取消后拒绝新准入，已承诺的调用完成或结算取消，未派发的声明补 tool_not_dispatched。进程丢失按 110 恢复，不重发工具或尝试。

5. T-01 验证旧阅读器对新记录的处理。若会错误续写，增强模式使用新会话格式号，显式新建，旧写者在追加前拒绝，新端双读，既有 v1 续跑保持旧策略。兼容性须以冻结旧二进制实测。

6. 对照轨迹（省略公共起止事件）：request/prepared#1 → assistant/attempt(503) → request/prepared#2 → assistant/message(A,B) → tool/call[0] → tool/call[1] → tool/result[0] → tool/result[1]。执行者即使 B 先结束，持久结果仍按 0、1 提交。同步失败立即停止新准入，丢失的结果按已提交前缀恢复。

### 规范增量

- SD-01 `docs/specs/modules/harness-run-loop.md`，单次串行扩为可选重试、干预、用量与并发结算（AC-01、AC-02）。
- SD-02 `docs/specs/modules/harness-session-store.md`，补尝试和调用索引、版本准入及恢复配对（AC-02、AC-03）。
- SD-03 `docs/specs/modules/harness-ape-tools.md`，引入纯工具并行资格及隔离执行槽（AC-02）。

合入时在设计 014 §6.1 回填实际选择和保留差异，在路线 M2-A 回标本行及报告链接。

## 6. 测试设计

以下用例均待执行。T-02 新增 `tests/test_115_agent_scheduling.py`，按 V 编号提供可独立运行的测试。使用隔离 home、工作区与运行目录，捕获真实进程退出、请求、事件及磁盘结果。实施完成后在 worktree 根目录执行以下命令。

```powershell
python harness/prepare.py
python tests/test_115_agent_scheduling.py
```

核对 `harness/build/provenance.json` 与本次 `harness/build/musk-next.exe` 的哈希。回归逐个执行 `python <文件>`，范围为 `tests/test_108_native_harness.py`、`tests/test_109_agent_loop.py`、`tests/test_110_session_store.py`、`tests/test_111_ape_tools.py`、`tests/test_112_service_registry.py`、`tests/test_113_model_providers.py`、`tests/test_114_tool_registry.py`。

- V-01 第一次 503、第二次成功。两份业务请求相同，失败 attempt 一条、成功消息一条、step 一个，用量按实值相加。连续 503 最多两次，401、半流断开各一次。退避期间取消退出 130。
- V-02 两个真实纯工具用屏障使后者先完成，以进入和退出时间证明重叠，峰值 2。第二请求仍为 A、B。再用重复 id、第三个调用及串行工具，核对外部计数、顺序和并发上限。
- V-03 在已提交未执行、部分完成未写入、首结果已同步时逐次强杀。核对按索引恢复的 unknown、未派发与原结果。第三进程零重复。新旧读写器交叉跑 v1 和增强日志，拒绝时哈希不变。
- V-04 同一轮次在流中追加甲乙、在批间取消、在最终消息后追加。下一步恰按序消费一次或明确返回未消费。注入同步失败后无新发送和分派。默认配置仍满足 109 的 13 条事件。

**V-05 双端对照。** 双端重放 503 后成功、两个延迟不同的工具和一次 steer。比较尝试、最终消息、后续请求及终态，按事件语义列出取消差异。 用 `git -C D:/github/deepseek-harness show 9c2670d3:packages/core/agent-loop/src/agent.ts` 核对入口。基于固定提交的隔离副本运行，记录实际命令、版本、输入、原始输出摘要和归一化差异。按设计 §6.1 比较，禁止以当前 alpha 检出代替 RC。上游无法执行时记录阻塞和替代验证，只对实跑行为给出兼容结论。

## 7. 验收标准

- AC-01 重试次数、消息和用量有可重建的记录（V-01、V-04）。
- AC-02 真实并行有上限，取消与干预边界确定（V-02、V-04）。
- AC-03 兼容读写和强杀恢复均无多余工具效果（V-02、V-03）。
- AC-04 复审独立核对 V-05 与全部差异，逐项标记已验证、未测或暂缓。合入负责人核验落地代码、规范增量、回归结果及报告。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-115/auto-musk`，分支 `plan-115-dev`。按 T 编号登记同名任务。定型由核心负责人完成，Flash 指 DeepSeek Flash，可按已冻结输入独立派工。

- [ ] T-01 派工=核心负责人先定型，前置 PLAN-114。定型兼容格式、尝试状态表与提交屏障，用旧 exe 和两路实际 AV 验证旧写者隔离及真实并行；把样例、命令和决策写入 §9（owner_stage: work，AC-01–04）。
- [ ] T-02 派工=Flash，前置 T-01。在 `tests/test_115_agent_scheduling.py` 编写 V-01–04 的输入与断言，收集 V-05 对照输入并记录两端启动参数。先用错误输入验证断言能捕获错误，并记录当前实现缺失的行为（owner_stage: work，AC-01–04）。
- [ ] T-03 派工=核心负责人，前置 T-01、T-02。新增 agent/schedule.at 并改 agent/turn.at，处理重试、用量、取消和干预入队（owner_stage: work，V-01、02，AC-01、02）。
- [ ] T-04 派工=核心负责人，前置 T-03。实现隔离执行槽、session/memory.at 配对和 host/session_service.rs 格式门禁，接通乱序完成和恢复（owner_stage: work，V-01–04，AC-01–03）。
- [ ] T-05 派工=Flash 整理并执行，核心负责人核签，前置 T-04。完成 §5 规范增量、§6 回归与 V-05，记录产物哈希、实测及偏差（owner_stage: work，AC-01–04）。
- [ ] T-06 派工=独立复审，前置 T-05。绑定提交与当前修订，独立复验 V-01–05，以反向完成、相同 id、同步失败和第三次启动独立重放状态机，核对磁盘前缀，出具正式结论（owner_stage: review，AC-01–04）。
- [ ] T-07 派工=合入负责人，前置 T-06 通过。按 AGENTS.md 在 rebase 前后运行 wt-guard，快进合入并核对落地树；复验受影响用例，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，原 r1 草案依用户决定撤销。实施、复审与合入均未发生，后续无任务。

## 10. 待澄清事项

T-01 由会话负责人锁定增强格式、控制接口和并发传输机制。若共享 req/ack 会串包，先实现每槽隔离和独立预算。仅有顺序执行记录无法关闭并发验收。
