---
plan_id: PLAN-119
status: archived
completion_kind: cancelled
feature_name: AutoUI 原生桌面与跨端续跑
author: [Codex]
created_at: 2026-12-13
updated_at: 2026-12-13
plan_revision: 1
current_step: 0
total_steps: 7
supersedes_spec_components:
  - docs/specs/modules/harness-interactive.md
new_spec_components:
  - docs/specs/modules/harness-desktop.md
touched_goals:
  - goal-agent
---

# PLAN-119 · AutoUI 原生桌面与跨端续跑

> **已取消 · 2026-12-13**　原型路线终止，未进入实施。下文是撤销前的草案，仅供追溯。新路线见[源码移植路线](../../../roadmaps/native-harness.md)。

## 0. 变更摘要

M2-B，前置 PLAN-118。用户能在真实 Windows AutoUI 窗口管理多个会话，收发、审批、取消和重开，并能与 CLI 接续同一会话。

## 1. 目标

- 真窗可构建、输入、流式显示和切换会话（AC-01）。
- 授权、断连、冲突和关闭都有确定结果（AC-02）。
- CLI 与桌面可相互接续，M2-B 联验通过（AC-03）。

## 2. 架构方案

AutoUI 视图 → 117 共享 Run API → 模型、工具与 Store → 有界事件订阅 → 按会话和序号呈现。相对路径以仓库根为准，Auto 模块简写相对 `harness/src/`。

## 3. 技术栈

Windows x64，Auto → Rust 原生构建，Python 进程级验收。使用 AutoUI 原生构建、Windows 真窗自动化与共享 Auto 运行库。

## 4. 需求分析与背景调查

[设计 014 §2–6.1](../../../designs/014-native-harness.md) · [M2-B 路线](../../../roadmaps/native-harness.md#m2) · PLAN-117 待交付的 `docs/specs/modules/harness-interactive.md`

调研基线为 auto-musk `52a442d`。新 harness/src/main.at 是独立 CLI，旧 front/ace 属于既有产品。auto-ui@02722d41 有 examples/ui/ace-hello-minimal/src/front/app-a2r.at 和 ace-base-style-parity/tools/capture_window.py，证明有候选源和采集方法。与新运行库共同构建、事件接入和真窗输入均待验证。

用户已确认按源码对照制定第二批计划。本文为 r1 草案，§5 的新增参数与阈值为拟定方案。实施范围限 auto-musk 的独立 harness、测试及相关规范。外部仓库作只读依赖，旧版发布切换归 M4。进入 work 前核对 PLAN-118 的落地哈希和 §5 依赖；本批此前计划的新增接口均为预期形态。

### DSH 源码映射与行为兼容矩阵

固定 `dsh-v0.2.2-rc.5`（`9c2670d3`）。下表是目标与差异决策，实测结论填入 §9。

| DSH 路径与符号 | Musk 落点 | 目标 | 取舍 |
|---|---|---|---|
| `apps/desktop/src/backend-controller.ts` · `DesktopBackendController.start / stop / close` | harness/desktop/src/front/app.at（新增）与 host/runtime.at（117） | 自主替代 | AutoUI 原生窗口和本地运行库，省去 Electron 启动层 |
| `packages/api/session-controller/src/agent.ts` · `ApiSessionAgentController.resume` | harness/desktop/src/session_view.at（新增） | 部分复刻 | 只处理本地会话、观察与恢复，暂缓远端会话 |

## 5. 详细设计

1. 新增 harness/desktop/ 原生目标和构建脚本，产物 musk-next-desktop.exe，显式 --home、--profile 和启动工作区共用 CLI 的定义。以 AutoUI 原生窗口承载侧栏会话列表、新建、消息区、输入发送、停止和操作确认。显示模型、运行状态、可重试错误与取消结果。沿用 Musk 自有界面语言。

2. 窗口线程只处理视图和输入，运行线程持有 117 句柄。所有模型、权限、日志操作经过同一份 Auto 运行库。每个视图持有 session、运行代次、最后已提交 seq，预览独立。切换到其他会话时丢弃旧代次的迟到事件，丢失持久事件时从订阅补读。

3. 首版单活动运行，切换前要求明确停止或等候，租约冲突只显示忙。审批展示 118 绑定内容，确认按钮提交后失效。关闭或断开审批视图使未决操作失效。运行中关窗先请求取消，等待任务和订阅关闭并释放实例。

4. 重开通过 list 与共享读取接口恢复。对已提交未结算调用沿用 110/115 的恢复流程。UI 暂存内容和重复预览不写成用户消息。采集空闲、流中和工具运行时整个进程树资源，注明构建配置，交给 M3 做发布对照。

### 规范增量

- SD-01 `docs/specs/modules/harness-desktop.md`，新增原生构建、视图投影、审批与关闭契约（AC-01、AC-02）。
- SD-02 `docs/specs/modules/harness-interactive.md`，将单终端接口扩展为共享窗口消费者并验证跨端续跑（AC-02、AC-03）。

合入时在设计 014 §6.1 回填实际选择和保留差异，在路线 M2-B 回标本行及报告链接。

## 6. 测试设计

以下用例均待执行。T-02 新增 `tests/test_119_autoui_desktop.py`，按 V 编号提供可独立运行的测试。使用隔离 home、工作区与运行目录，捕获真实进程退出、请求、事件及磁盘结果。实施完成后在 worktree 根目录执行以下命令。

```powershell
python harness/prepare.py
python harness/desktop/prepare.py
python tests/test_119_autoui_desktop.py
```

核对 `harness/build/provenance.json` 与本次 `harness/build/musk-next.exe` 的哈希。回归逐个执行 `python <文件>`，范围为 `tests/test_108_native_harness.py`、`tests/test_109_agent_loop.py`、`tests/test_110_session_store.py`、`tests/test_111_ape_tools.py`、`tests/test_112_service_registry.py`、`tests/test_113_model_providers.py`、`tests/test_114_tool_registry.py`、`tests/test_115_agent_scheduling.py`、`tests/test_116_native_io_benchmark.py`、`tests/test_117_interactive_cli.py`、`tests/test_118_workspace_tools.py`。

需要可见 Windows 桌面。T-01 记录实际原生构建命令，T-03 将其封装为 python harness/desktop/prepare.py。T-02 编写的真窗套件在构建完成后运行；无桌面会话标记待验。

- V-01 用新增 python harness/desktop/prepare.py 构建，从空白运行目录启动真实 exe。记录可见 HWND、PID、可输入控件和首帧；中文发送后在结束前看到第一片，最后只有一条完整回答。截图配事件和服务端请求。
- V-02 CLI 建 S1，窗口续跑，创建 S2，切换回 S1。注入慢队列、重复序号和迟到分片，验证无串话。CLI 占写租约时窗口提示忙，释放后重试成功。
- V-03 窗口内实际拒绝一次编辑再批准一次，核对文件与请求；等待审批中关窗、生成中停止、工具运行中关窗各一轮。重开无自动批准、无重复效果，无后代进程或残留锁。
- V-04 M2-B 联验用同一 home、cwd、profile 及 S1，经 CLI → 真窗 → CLI。inspect 和下一请求有完全一致的历史和工具结果。切换至第二模型路由再测取消。保存真窗操作、资源、磁盘状态及跨端对照。

**V-05 双端对照。** 对照 RC 桌面控制器的准备中关闭、运行中停止和会话重开，比较终态与资源释放。窗口造型和平台控件仅验本地可用性。 用 `git -C D:/github/deepseek-harness show 9c2670d3:apps/desktop/src/backend-controller.ts` 核对入口。基于固定提交的隔离副本运行，记录实际命令、版本、输入、原始输出摘要和归一化差异。按设计 §6.1 比较，禁止以当前 alpha 检出代替 RC。上游无法执行时记录阻塞和替代验证，只对实跑行为给出兼容结论。

## 7. 验收标准

- AC-01 真窗可构建、输入、流式显示和切换会话（V-01、V-02）。
- AC-02 授权、断连、冲突和关闭都有确定结果（V-02、V-03）。
- AC-03 CLI 与桌面可相互接续，M2-B 联验通过（V-03、V-04）。
- AC-04 复审独立核对 V-05 与全部差异，逐项标记已验证、未测或暂缓。合入负责人核验落地代码、规范增量、回归结果及报告。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-119/auto-musk`，分支 `plan-119-dev`。按 T 编号登记同名任务。定型由核心负责人完成，Flash 指 DeepSeek Flash，可按已冻结输入独立派工。

- [ ] T-01 派工=核心负责人先定型，前置 PLAN-118。最小 AutoUI 原生真窗链接 117 的同源运行接口，执行一次真实提交与关窗，冻结构建命令、线程边界与事件泵；把样例、命令和决策写入 §9（owner_stage: work，AC-01–04）。
- [ ] T-02 派工=Flash，前置 T-01。在 `tests/test_119_autoui_desktop.py` 编写 V-01–04 的输入与断言，收集 V-05 对照输入并记录两端启动参数。先用错误输入验证断言能捕获错误，并记录当前实现缺失的行为（owner_stage: work，AC-01–04）。
- [ ] T-03 派工=定型后 Flash 按样例实施，核心负责人检查接口，前置 T-01、T-02。新增 harness/desktop/prepare.py、桌面入口与 session_view.at，完成列表、新建、发送、取消和按序恢复（owner_stage: work，V-01、02，AC-01、02）。
- [ ] T-04 派工=核心负责人，前置 T-03。接入 118 确认、关闭回收、冲突提示及资源采样，跑通 M2-B 的三段交接（owner_stage: work，V-01–04，AC-01–03）。
- [ ] T-05 派工=Flash 整理并执行，核心负责人核签，前置 T-04。完成 §5 规范增量、§6 回归与 V-05，记录产物哈希、实测及偏差（owner_stage: work，AC-01–04）。
- [ ] T-06 派工=独立复审，前置 T-05。绑定提交与当前修订，独立复验 V-01–05，独立从空目录启动真窗，操作两个会话，审批期间关窗并用 CLI 复查会话、文件和进程树，出具正式结论（owner_stage: review，AC-01–04）。
- [ ] T-07 派工=合入负责人，前置 T-06 通过。按 AGENTS.md 在 rebase 前后运行 wt-guard，快进合入并核对落地树；复验受影响用例，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，原 r1 草案依用户决定撤销。实施、复审与合入均未发生，后续无任务。

## 10. 待澄清事项

T-01 由桌面负责人验证 AutoUI 的事件注入、共享库接线和真窗工具链。若只能展示静态页或必须另起旧后端，提交最小复现和具体依赖缺口，暂停 T-03。
