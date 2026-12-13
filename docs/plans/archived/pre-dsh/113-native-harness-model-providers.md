---
plan_id: PLAN-113
status: archived
completion_kind: cancelled
feature_name: 模型接口、DeepSeek 直连与 aaid
author: [Codex]
created_at: 2026-12-13
updated_at: 2026-12-13
plan_revision: 1
current_step: 0
total_steps: 7
supersedes_spec_components:
  - docs/specs/modules/harness-run-loop.md
  - docs/specs/modules/harness-host.md
new_spec_components:
  - docs/specs/modules/harness-model-providers.md
touched_goals:
  - goal-agent
  - goal-security
---

# PLAN-113 · 模型接口、DeepSeek 直连与 aaid

> **已取消 · 2026-12-13**　原型路线终止，未进入实施。下文是撤销前的草案，仅供追溯。新路线见[源码移植路线](../../../roadmaps/native-harness.md)。

## 0. 变更摘要

M2-A，前置 PLAN-112。同一轮次驱动可以切换 DeepSeek HTTPS 直连和 auto-ai 的 aaid 流。调用者得到一致的文本、工具、用量、取消与错误分类。

## 1. 目标

- 直连和真实网关都完成两请求工具轮次并可换路续跑（AC-01）。
- 传输、协议、认证与用量分类正确，凭据无泄露（AC-02）。
- 取消和超时终止唯一，旧模型仍可用（AC-03）。

## 2. 架构方案

112 的 model 角色 → 冻结逻辑请求 → 适配器编码 → 可取消传输 → 协议解码 → 单一归一化终态 → 会话投影。相对路径以仓库根为准，Auto 模块简写相对 `harness/src/`。

## 3. 技术栈

Windows x64，Auto → Rust 原生构建，Python 进程级验收。实测本机 HTTPS、SSE 和 aaid。

## 4. 需求分析与背景调查

[设计 014 §2–6.1](../../../designs/014-native-harness.md) · [M2-A 路线](../../../roadmaps/native-harness.md#m2) · [run-loop](../../../specs/modules/harness-run-loop.md) · [host](../../../specs/modules/harness-host.md)

调研基线为 auto-musk `52a442d`。harness/src/model/provider.at 的 run_stream 仅有回放和 HTTP，host/io_service.rs 限 loopback。auto-ai@f1cac46 的 crates/auto-ai-client/src/lib.at · complete_stream 在 /v1/chat/completions 读 text、error 与 done，parse_tool_calls 读取 id/name/input。它和 chat-completion 的 choices 分片不同。

用户已确认按源码对照制定第二批计划。本文为 r1 草案，§5 的新增参数与阈值为拟定方案。实施范围限 auto-musk 的独立 harness、测试及相关规范。外部仓库作只读依赖，旧版发布切换归 M4。进入 work 前核对 PLAN-112 的落地哈希和 §5 依赖；本批此前计划的新增接口均为预期形态。

### DSH 源码映射与行为兼容矩阵

固定 `dsh-v0.2.2-rc.5`（`9c2670d3`）。下表是目标与差异决策，实测结论填入 §9。

| DSH 路径与符号 | Musk 落点 | 目标 | 取舍 |
|---|---|---|---|
| `packages/llm/llm/src/types.ts` · `StreamChunk` | model/provider.at · run_stream 与 model/stream.at | 部分复刻 | 首批文本、工具、finish 和 usage，暂缓多模态 |
| `packages/llm/llm-deepseek/src/adapter.ts` · `DeepSeekAdapter` | model/deepseek.at、model/aaid.at（新增） | 自主替代 | 共享流语义，网关保留 Auto 自身协议 |

## 5. 详细设计

1. 新增 model.deepseek（完整 HTTPS url、model、api_key_env）和 model.aaid（本机 base_url、model）。保留原 model.http 的本地限制。提供者先返回可记录的请求体和私有传输参数，request/prepared 对应实际业务正文。认证只在传输处解析，拒绝明文直连、无效证书、跨源重定向和缺失引用，禁向 aaid 转交直连密钥。

2. 直连按 index 拼 choices[0].delta.tool_calls[].function.arguments，finish_reason 后处理独立 usage 块再读 [DONE]。按实测协议保留后续请求必需的推理字段与工具关联，禁止把推理串拼入可见正文。网关按已核实的 CompletionRequest 编码，处理 SSE 的 type=error 和 type=done，后者取 tool_calls、stop_reason、usage。

3. 样例：网关 `data: {"type":"done","tool_calls":[{"id":"c1","name":"probe","input":{"text":"甲"}}],"usage":{"input_tokens":5,"output_tokens":2}}`。直连以相同 id 和序列化 arguments 分片送达。归一为同一个调用，输入/输出 token 为 5/2。未知用量留空，网关缓存读写单列。用真实守护进程记录校正可选字段。

4. 显式分类配置、认证、限流、上游暂时失败、连接超时、空闲超时、截断、协议错误和取消。新适配器返回 retryable 与提交状态，115 前只尝试一次。超时由测试注入短窗口，任一终态只发布一次。优先用现有平台 TLS，T-01 验证可中断读与证书链。

5. 两路接线样例：{id:"m",provider:"model.deepseek",settings:{url:"https://localhost:8443/v1/chat/completions",model:"fixture",api_key_env:"MUSK_TEST_KEY"}}。换路时整条替换为 {id:"m",provider:"model.aaid",settings:{base_url:"http://127.0.0.1:18080",model:"fixture"}}。测试时用已绑定端口替代示意端口。

### 规范增量

- SD-01 `docs/specs/modules/harness-model-providers.md`，新增双路配置、请求样例、凭据、用量和终态映射（AC-01、AC-02）。
- SD-02 `docs/specs/modules/harness-run-loop.md`，从单协议 SSE 扩为归一化请求和可分类终态（AC-01、AC-03）。
- SD-03 `docs/specs/modules/harness-host.md`，补充两种注册项和 TLS 传输边界（AC-02）。

合入时在设计 014 §6.1 回填实际选择和保留差异，在路线 M2-A 回标本行及报告链接。

## 6. 测试设计

以下用例均待执行。T-02 新增 `tests/test_113_model_providers.py`，按 V 编号提供可独立运行的测试。使用隔离 home、工作区与运行目录，捕获真实进程退出、请求、事件及磁盘结果。实施完成后在 worktree 根目录执行以下命令。

```powershell
python harness/prepare.py
python tests/test_113_model_providers.py
```

核对 `harness/build/provenance.json` 与本次 `harness/build/musk-next.exe` 的哈希。回归逐个执行 `python <文件>`，范围为 `tests/test_108_native_harness.py`、`tests/test_109_agent_loop.py`、`tests/test_110_session_store.py`、`tests/test_111_ape_tools.py`、`tests/test_112_service_registry.py`。

- V-01 本地可信测试证书模拟 DeepSeek。拆开 UTF-8、参数和 usage。取两次 POST，第二次含 c1 的唯一结果，最终文本与用量正确。真实 aaid 指向受控模型再跑一次，核对网关入口及下游正文，另用原始录制回放。
- V-02 模拟 401、429、503、握手失败、无效域名证书、网关 error、无终止断流。逐项断言分类；只有限流和暂时错误可进入后续重试策略。缺配置退出 2，传输失败退出 1，无工具执行。
- V-03 分别在等响应头、半个 SSE、静默连接时取消或超时，观察服务端连接释放、退出 130 或超时码。用假密钥扫描 inspect-config、stderr、运行目录、会话和测试报告，匹配数 0。
- V-04 同一 session 在两条路之间切换，验证工具 id 与结果能续读。对重复终态、缺 usage、done 后断开验证只结算一次。具备授权和凭据时另做最小真实供应商冒烟，登记时间、模型和脱敏结果。

**V-05 双端对照。** 将同一 DeepSeek 响应交给 RC 适配器和本地适配器，比较可见文本、工具参数、停止原因及用量。aaid 以真实守护进程收发为准。 用 `git -C D:/github/deepseek-harness show 9c2670d3:packages/llm/llm/src/types.ts` 核对入口。基于固定提交的隔离副本运行，记录实际命令、版本、输入、原始输出摘要和归一化差异。按设计 §6.1 比较，禁止以当前 alpha 检出代替 RC。上游无法执行时记录阻塞和替代验证，只对实跑行为给出兼容结论。

## 7. 验收标准

- AC-01 直连和真实网关都完成两请求工具轮次并可换路续跑（V-01、V-04）。
- AC-02 传输、协议、认证与用量分类正确，凭据无泄露（V-02、V-03）。
- AC-03 取消和超时终止唯一，旧模型仍可用（V-03、V-04）。
- AC-04 复审独立核对 V-05 与全部差异，逐项标记已验证、未测或暂缓。合入负责人核验落地代码、规范增量、回归结果及报告。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-113/auto-musk`，分支 `plan-113-dev`。按 T 编号登记同名任务。定型由核心负责人完成，Flash 指 DeepSeek Flash，可按已冻结输入独立派工。

- [ ] T-01 派工=核心负责人先定型，前置 PLAN-112。探测 TLS、取消与 aaid 的真实路由，保存脱敏请求和分帧响应、状态分类表及归一化样例；把样例、命令和决策写入 §9（owner_stage: work，AC-01–04）。
- [ ] T-02 派工=Flash，前置 T-01。在 `tests/test_113_model_providers.py` 编写 V-01–04 的输入与断言，收集 V-05 对照输入并记录两端启动参数。先用错误输入验证断言能捕获错误，并记录当前实现缺失的行为（owner_stage: work，AC-01–04）。
- [ ] T-03 派工=定型后 Flash 按样例实施，核心负责人检查接口，前置 T-01、T-02。在 model/ 下实现两个编解码器、用量和失败映射，接入 112 注册项并保留旧提供者（owner_stage: work，V-01、02，AC-01、02）。
- [ ] T-04 派工=核心负责人，前置 T-03。在 host/io_service.rs、host/bridge.at 与 agent/turn.at 接通 TLS、取消、超时和真实 aaid，完成凭据隔离（owner_stage: work，V-01–04，AC-01–03）。
- [ ] T-05 派工=Flash 整理并执行，核心负责人核签，前置 T-04。完成 §5 规范增量、§6 回归与 V-05，记录产物哈希、实测及偏差（owner_stage: work，AC-01–04）。
- [ ] T-06 派工=独立复审，前置 T-05。绑定提交与当前修订，独立复验 V-01–05，从 aaid 实际 HTTP 写出端反查样例，独立构造碎片和静默连接，检查第二请求及密钥边界，出具正式结论（owner_stage: review，AC-01–04）。
- [ ] T-07 派工=合入负责人，前置 T-06 通过。按 AGENTS.md 在 rebase 前后运行 wt-guard，快进合入并核对落地树；复验受影响用例，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，原 r1 草案依用户决定撤销。实施、复审与合入均未发生，后续无任务。

## 10. 待澄清事项

T-01 由模型负责人核对当前 aaid 的启动命令、可选模型路由、推理续传及工具请求字段。若守护进程无法接测试模型，记录真实阻塞与上游需求，回放只覆盖编解码。缺供应商授权单列未测。
