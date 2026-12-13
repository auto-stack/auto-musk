---
plan_id: PLAN-114
status: archived
completion_kind: cancelled
feature_name: 通用工具注册与 APE 扩展
author: [Codex]
created_at: 2026-12-13
updated_at: 2026-12-13
plan_revision: 1
current_step: 0
total_steps: 7
supersedes_spec_components:
  - docs/specs/modules/harness-ape-tools.md
  - docs/specs/modules/harness-run-loop.md
new_spec_components: []
touched_goals:
  - goal-agent
  - goal-security
---

# PLAN-114 · 通用工具注册与 APE 扩展

> **已取消 · 2026-12-13**　原型路线终止，未进入实施。下文是撤销前的草案，仅供追溯。新路线见[源码移植路线](../../../roadmaps/native-harness.md)。

## 0. 变更摘要

M2-A，前置 PLAN-113。同一 profile 同时挂载不同名称、不同参数的 APE 工具。用户新增第三个包只改包和配置即可让模型发现并实际调用。

## 1. 目标

- 同一宿主可执行不同 schema 和新包（AC-01）。
- 拒绝发生在正确阶段，过期贡献零执行（AC-02）。
- 预算、侧车失败和恢复均有唯一可追踪结果（AC-03）。

## 2. 架构方案

服务实例 → 读取声明和安装目录 → ToolRegistry → step 快照 → schema 发布 → 参数验证与复查 → 公开 AV 执行 → 结果。相对路径以仓库根为准，Auto 模块简写相对 `harness/src/`。

## 3. 技术栈

Windows x64，Auto → Rust 原生构建，Python 进程级验收。使用公开 auto-ape、ace-av-core 与现有 Rust 侧车。

## 4. 需求分析与背景调查

[设计 014 §2–6.1](../../../designs/014-native-harness.md) · [M2-A 路线](../../../roadmaps/native-harness.md#m2) · [ape-tools](../../../specs/modules/harness-ape-tools.md) · [run-loop](../../../specs/modules/harness-run-loop.md)

调研基线为 auto-musk `52a442d`。harness/src/tools/probe.at 的 has_tool、definitions_json、args_ok 固定 probe(text)，agent/turn.at 直接调用。tools/ape.at 的 ApeSel 仅表示单个绑定。harness/ape-host/src/main.rs 同时含打包夹具和公开执行路径。auto-lang@7530eb1973 的可用性须用公开入口复验。

用户已确认按源码对照制定第二批计划。本文为 r1 草案，§5 的新增参数与阈值为拟定方案。实施范围限 auto-musk 的独立 harness、测试及相关规范。外部仓库作只读依赖，旧版发布切换归 M4。进入 work 前核对 PLAN-113 的落地哈希和 §5 依赖；本批此前计划的新增接口均为预期形态。

### DSH 源码映射与行为兼容矩阵

固定 `dsh-v0.2.2-rc.5`（`9c2670d3`）。下表是目标与差异决策，实测结论填入 §9。

| DSH 路径与符号 | Musk 落点 | 目标 | 取舍 |
|---|---|---|---|
| `packages/core/tools/src/executor.ts` · `ToolModelInput / ToolExecutor` | tools/registry.at（新增）及 agent/turn.at | 部分复刻 | 按步确定 schema 和可用名，批并行移交 115 |
| `packages/core/tools/src/pipeline.ts` · `ToolExecutionPipeline` | tools/ape.at · step_snapshot / dispatch | 自主替代 | APE 的安装代次、授权与 AV 预算由本地宿主管理 |

## 5. 详细设计

1. 沿用 tools.ape 标量配置。新增 descriptor 指向宿主配置根中的声明文件。例如 `{"name":"label","description":"标记输入","parameters":{"type":"object","properties":{"tag":{"type":"string"}},"required":["tag"],"additionalProperties":false}}`。旧绑定缺声明时仅既有 probe 使用兼容默认值。工具名和贡献 id 分开，按配置序发布，重名拒绝。

2. 首批接受封闭对象、string/integer/boolean 标量、required 子集。拒绝未知关键字、重复字段、非整数字面量冒充整数、缺必填和额外字段。工具输入为验证过的 JSON，仍用 main(input str) str 输出含 text 的 JSON，维持 111 的 64 KiB 结果限制与 AV 预算。

3. 宿主在每步生成不可变的名称→声明摘要、包、贡献、版本、代次、载荷摘要与授权快照。模型请求和实际分派共用。分派按当前安装字节与授权复查，声明变化不重定向旧调用。撤权、字节损坏、代次变化分别核对 tool_revoked、ape_integrity、tool_generation_changed，均零执行。

4. 将固定包生成移到夹具路径，运行时从已安装贡献读 ABC；声明无法扩大包权限。保留同名 A/B 显式切换、tools.probe 旧配置和三停点恢复。多个工具独立计数，失败结果仍关联原 call_id。

### 规范增量

- SD-01 `docs/specs/modules/harness-ape-tools.md`，由 probe 单一绑定扩为声明、注册、快照和多贡献分派，补全完整性诊断（AC-01、AC-02）。
- SD-02 `docs/specs/modules/harness-run-loop.md`，工具表来自快照，校验按各自 schema（AC-01、AC-03）。

合入时在设计 014 §6.1 回填实际选择和保留差异，在路线 M2-A 回标本行及报告链接。

## 6. 测试设计

以下用例均待执行。T-02 新增 `tests/test_114_tool_registry.py`，按 V 编号提供可独立运行的测试。使用隔离 home、工作区与运行目录，捕获真实进程退出、请求、事件及磁盘结果。实施完成后在 worktree 根目录执行以下命令。

```powershell
python harness/prepare.py
python tests/test_114_tool_registry.py
```

核对 `harness/build/provenance.json` 与本次 `harness/build/musk-next.exe` 的哈希。回归逐个执行 `python <文件>`，范围为 `tests/test_108_native_harness.py`、`tests/test_109_agent_loop.py`、`tests/test_110_session_store.py`、`tests/test_111_ape_tools.py`、`tests/test_112_service_registry.py`、`tests/test_113_model_providers.py`。另按 [公开探针说明](../../../../harness/probes/ape-public/README.md) 准备独立探针，运行 `python tests/test_111_ape_public.py`。

- V-01 实装 label(tag:string) 和 count(n:integer)，令 ABC 分别返回 L、N。模型逆注册序调用，断言两份 schema、两次实际 AV 执行、下一请求 id 和结果各自对应。保持宿主哈希固定，再加入第三包并执行。
- V-02 同名、缺声明、非法 schema、缺 signature、未知名、错误类型、额外字段逐项测试。配置失败在请求前结束，调用失败禁止进入 AV。旧 probe/text 的错误仍按 109、111 结算。
- V-03 停在快照后，分别撤权、替换版本、改已安装字节、替换声明。核对拒绝阶段和执行数零；新 step 重新取合法快照后可执行。两个包同名时显式切换 A/B，另测不相关包变化。
- V-04 真实 ABC 超预算、输出超限及侧车退出，按 111 区分可结算错误与基础设施失败。强杀已提交的调用，续跑报告 unknown，执行计数不增加。

**V-05 双端对照。** 给 DSH ToolExecutor 和 Musk 同一组异构定义、合法调用和非法参数。比较可见名称、参数拒绝阶段与结果关联，APE 代次另测。 用 `git -C D:/github/deepseek-harness show 9c2670d3:packages/core/tools/src/executor.ts` 核对入口。基于固定提交的隔离副本运行，记录实际命令、版本、输入、原始输出摘要和归一化差异。按设计 §6.1 比较，禁止以当前 alpha 检出代替 RC。上游无法执行时记录阻塞和替代验证，只对实跑行为给出兼容结论。

## 7. 验收标准

- AC-01 同一宿主可执行不同 schema 和新包（V-01、V-04）。
- AC-02 拒绝发生在正确阶段，过期贡献零执行（V-02、V-03）。
- AC-03 预算、侧车失败和恢复均有唯一可追踪结果（V-03、V-04）。
- AC-04 复审独立核对 V-05 与全部差异，逐项标记已验证、未测或暂缓。合入负责人核验落地代码、规范增量、回归结果及报告。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-114/auto-musk`，分支 `plan-114-dev`。按 T 编号登记同名任务。定型由核心负责人完成，Flash 指 DeepSeek Flash，可按已冻结输入独立派工。

- [ ] T-01 派工=核心负责人先定型，前置 PLAN-113。用公开打包、安装、枚举和执行入口验证两个非 probe 贡献，冻结声明子集、错误表及安装目录读取规则；把样例、命令和决策写入 §9（owner_stage: work，AC-01–04）。
- [ ] T-02 派工=Flash，前置 T-01。在 `tests/test_114_tool_registry.py` 编写 V-01–04 的输入与断言，收集 V-05 对照输入并记录两端启动参数。先用错误输入验证断言能捕获错误，并记录当前实现缺失的行为（owner_stage: work，AC-01–04）。
- [ ] T-03 派工=定型后 Flash 按样例实施，核心负责人检查接口，前置 T-01、T-02。新增 tools/registry.at，将 tools/probe.at 的定义移到兼容注册项，更新 host/run.at 和请求生成（owner_stage: work，V-01、02，AC-01、02）。
- [ ] T-04 派工=核心负责人，前置 T-03。扩展 tools/ape.at、harness/ape-host/src/main.rs 与 agent/turn.at，完成多绑定复查和真实分派（owner_stage: work，V-01–04，AC-01–03）。
- [ ] T-05 派工=Flash 整理并执行，核心负责人核签，前置 T-04。完成 §5 规范增量、§6 回归与 V-05，记录产物哈希、实测及偏差（owner_stage: work，AC-01–04）。
- [ ] T-06 派工=独立复审，前置 T-05。绑定提交与当前修订，独立复验 V-01–05，只修改包和声明接入未见过的工具，分别篡改声明与已安装字节并核对外部计数，出具正式结论（owner_stage: review，AC-01–04）。
- [ ] T-07 派工=合入负责人，前置 T-06 通过。按 AGENTS.md 在 rebase 前后运行 wt-guard，快进合入并核对落地树；复验受影响用例，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，原 r1 草案依用户决定撤销。实施、复审与合入均未发生，后续无任务。

## 10. 待澄清事项

T-01 由工具负责人验证公开 API 可读取多个贡献及其身份。若只能通过内部 API 完成，记录失败阶段和最小上游需求，暂停多包接线。
