---
plan_id: PLAN-117
status: archived
completion_kind: cancelled
feature_name: 交互式 CLI 与共享 Run API
author: [Codex]
created_at: 2026-12-13
updated_at: 2026-12-13
plan_revision: 1
current_step: 0
total_steps: 7
supersedes_spec_components:
  - docs/specs/modules/harness-host.md
  - docs/specs/modules/harness-run-loop.md
new_spec_components:
  - docs/specs/modules/harness-interactive.md
touched_goals:
  - goal-agent
---

# PLAN-117 · 交互式 CLI 与共享 Run API

> **已取消 · 2026-12-13**　原型路线终止，未进入实施。下文是撤销前的草案，仅供追溯。新路线见[源码移植路线](../../../roadmaps/native-harness.md)。

## 0. 变更摘要

M2-B，前置 PLAN-116。让用户在 Windows 终端持续对话，创建和切换会话，打断正在生成的回答，并为桌面提供同一套可调用的运行接口。

## 1. 目标

- 真实终端可多轮操作、切换和恢复（AC-01）。
- 中断可继续对话，订阅者投影一致（AC-02）。
- 共享调用者与原机器接口均可运行，退出回收完整（AC-03）。

## 2. 架构方案

chat 命令或桌面调用者 → Run API → 115 调度器与 Store → 已提交事件和实时预览 → 终端投影。相对路径以仓库根为准，Auto 模块简写相对 `harness/src/`。

## 3. 技术栈

Windows x64，Auto → Rust 原生构建，Python 进程级验收。使用 Windows ConPTY 和现行 JSONL 信封。

## 4. 需求分析与背景调查

[设计 014 §2–6.1](../../../designs/014-native-harness.md) · [M2-B 路线](../../../roadmaps/native-harness.md#m2) · [host](../../../specs/modules/harness-host.md) · [run-loop](../../../specs/modules/harness-run-loop.md)

调研基线为 auto-musk `52a442d`。harness/src/main.at 的 main 只派发 start、inspect-config、run、inspect、list 等一次性命令。host/run.at 的 run_once 包住一个 turn，model/provider.at 直接 print 增量。session/memory.at 维护 seq，110 的 inspect 在活动写租约下返回 session_busy。

用户已确认按源码对照制定第二批计划。本文为 r1 草案，§5 的新增参数与阈值为拟定方案。实施范围限 auto-musk 的独立 harness、测试及相关规范。外部仓库作只读依赖，旧版发布切换归 M4。进入 work 前核对 PLAN-116 的落地哈希和 §5 依赖；本批此前计划的新增接口均为预期形态。

### DSH 源码映射与行为兼容矩阵

固定 `dsh-v0.2.2-rc.5`（`9c2670d3`）。下表是目标与差异决策，实测结论填入 §9。

| DSH 路径与符号 | Musk 落点 | 目标 | 取舍 |
|---|---|---|---|
| `packages/core/agent-loop/src/agent.ts` · `ReactLoopAgent.send / cancel` | host/runtime.at（新增） | 部分复刻 | 单个活动会话的输入、追加与取消 |
| `packages/bundle/headless/src/json-stream.ts` · `projectJsonRun` | cli/chat.at（新增）和 session/memory.at · commit | 自主替代 | 保留原 JSONL，另为终端投影视图 |
| `packages/api/session-controller/src/agent.ts` · `ApiSessionAgentController.resume` | host/run.at · inspect_command / list_command | 部分复刻 | 用进程内 API 共享恢复，暂缓远端控制器 |

## 5. 详细设计

1. 新增 musk-next --home H --profile P chat [--session ID]。指定 ID 续跑，未知 ID 明确提示；无参数建立新会话并显示可复用 id。支持 /new、/list、/resume ID、/cancel、/steer 文本、/exit。空行不发请求，未知斜杠命令给出提示，普通中文和空格保真。

2. 新增 Auto 运行接口，调用者持有运行句柄和事件订阅。提供 list、create、resume、submit、steer、cancel、close 和按 session/seq 补读，预留待确认通知与 resolve 接口给 118。终端和 119 共用实现。解耦原直接 print，run --json 通过原 JSONL 订阅器输出。

3. 每次只允许一个活动 turn。生成中普通新输入和切换提示忙，显式 steer 走 115。Ctrl+C 取消当前轮并回到提示符，空闲 Ctrl+C 清行。EOF 与 /exit 发起取消并等待关闭。结束后清除取消状态和残留输出，再允许发送。

4. 已提交消息在同步成功后显示，实时片段可合并，最终消息替换预览。慢读者使用有界队列，溢出补读持久事件。运行中由持锁者提供补读，禁止再抢 inspect 锁。每次切换释放旧租约并隔离其他会话迟到事件。

### 规范增量

- SD-01 `docs/specs/modules/harness-interactive.md`，新增 Run API、命令、输入和关闭语义（AC-01、AC-02）。
- SD-02 `docs/specs/modules/harness-host.md`，新增 chat 生命周期和终端控制信号（AC-01、AC-03）。
- SD-03 `docs/specs/modules/harness-run-loop.md`，直接输出改由订阅者消费，保留机器信封（AC-02、AC-03）。

合入时在设计 014 §6.1 回填实际选择和保留差异，在路线 M2-B 回标本行及报告链接。

## 6. 测试设计

以下用例均待执行。T-02 新增 `tests/test_117_interactive_cli.py`，按 V 编号提供可独立运行的测试。使用隔离 home、工作区与运行目录，捕获真实进程退出、请求、事件及磁盘结果。实施完成后在 worktree 根目录执行以下命令。

```powershell
python harness/prepare.py
python tests/test_117_interactive_cli.py
```

核对 `harness/build/provenance.json` 与本次 `harness/build/musk-next.exe` 的哈希。回归逐个执行 `python <文件>`，范围为 `tests/test_108_native_harness.py`、`tests/test_109_agent_loop.py`、`tests/test_110_session_store.py`、`tests/test_111_ape_tools.py`、`tests/test_112_service_registry.py`、`tests/test_113_model_providers.py`、`tests/test_114_tool_registry.py`、`tests/test_115_agent_scheduling.py`、`tests/test_116_native_io_benchmark.py`。

- V-01 在真实 Windows 伪终端启动 chat，输入中文两轮，/new、/list、/resume 回到原会话，核对第二次请求历史和两份 inspect。错误 id、空输入、忙时切换不得发额外请求。
- V-02 流到一半由终端发送真实 Ctrl+C，再发正常问题。服务端断连，磁盘只有一次 cancelled，进程仍可接收下一轮。另测 /steer、/cancel、EOF 和活动时 /exit，退出后立即可获得写租约。
- V-03 注入慢订阅者、断连和重复事件。按 session/seq 补齐，无双显或空洞；另一个进程 inspect 在写入中仍报 session_busy。run --json 逐行可解析且无提示符，109 与 110 原测试通过。
- V-04 从独立 Auto 调用者驱动同一 API 跑创建、提交、取消、关闭，核对与 chat 的终态及历史一致。关闭重复调用不触发第二次释放。

**V-05 双端对照。** 用同一两轮输入和取消点跑 RC 会话控制器与 Musk。比对恢复的请求和终态。终端命令语法与键盘行为按本地契约验证。 用 `git -C D:/github/deepseek-harness show 9c2670d3:packages/core/agent-loop/src/agent.ts` 核对入口。基于固定提交的隔离副本运行，记录实际命令、版本、输入、原始输出摘要和归一化差异。按设计 §6.1 比较，禁止以当前 alpha 检出代替 RC。上游无法执行时记录阻塞和替代验证，只对实跑行为给出兼容结论。

## 7. 验收标准

- AC-01 真实终端可多轮操作、切换和恢复（V-01、V-02）。
- AC-02 中断可继续对话，订阅者投影一致（V-02、V-03）。
- AC-03 共享调用者与原机器接口均可运行，退出回收完整（V-03、V-04）。
- AC-04 复审独立核对 V-05 与全部差异，逐项标记已验证、未测或暂缓。合入负责人核验落地代码、规范增量、回归结果及报告。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-117/auto-musk`，分支 `plan-117-dev`。按 T 编号登记同名任务。定型由核心负责人完成，Flash 指 DeepSeek Flash，可按已冻结输入独立派工。

- [ ] T-01 派工=核心负责人先定型，前置 PLAN-116。用真实 ConPTY 证明并行接收输入、显示分片和 Ctrl+C 可行，冻结句柄、事件回调和 118 的确认接口；把样例、命令和决策写入 §9（owner_stage: work，AC-01–04）。
- [ ] T-02 派工=Flash，前置 T-01。在 `tests/test_117_interactive_cli.py` 编写 V-01–04 的输入与断言，收集 V-05 对照输入并记录两端启动参数。先用错误输入验证断言能捕获错误，并记录当前实现缺失的行为（owner_stage: work，AC-01–04）。
- [ ] T-03 派工=核心负责人，前置 T-01、T-02。抽取 host/runtime.at，接入 host/run.at、model/provider.at 与 session/memory.at 的事件输出、控制和补读（owner_stage: work，V-01、02，AC-01、02）。
- [ ] T-04 派工=核心负责人，前置 T-03。新增 cli/chat.at 并接入 main.at、宿主控制台，完成切换、取消、EOF 和退出回收（owner_stage: work，V-01–04，AC-01–03）。
- [ ] T-05 派工=Flash 整理并执行，核心负责人核签，前置 T-04。完成 §5 规范增量、§6 回归与 V-05，记录产物哈希、实测及偏差（owner_stage: work，AC-01–04）。
- [ ] T-06 派工=独立复审，前置 T-05。绑定提交与当前修订，独立复验 V-01–05，独立经真实终端中断后再输入，模拟慢消费者，比较磁盘与显示，确认 run 管道没有交互内容，出具正式结论（owner_stage: review，AC-01–04）。
- [ ] T-07 派工=合入负责人，前置 T-06 通过。按 AGENTS.md 在 rebase 前后运行 wt-guard，快进合入并核对落地树；复验受影响用例，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，原 r1 草案依用户决定撤销。实施、复审与合入均未发生，后续无任务。

## 10. 待澄清事项

T-01 由终端负责人验证当前构建链控制台输入与异步取消可并存。若需 Rust 终端桥，限定在事件转发与平台 I/O；仅写 ctl/cancel 的测试不能代替键盘验证。
