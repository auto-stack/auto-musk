---
plan_id: PLAN-118
status: archived
completion_kind: cancelled
feature_name: 工作区工具与逐次审批
author: [Codex]
created_at: 2026-12-13
updated_at: 2026-12-13
plan_revision: 1
current_step: 0
total_steps: 7
supersedes_spec_components:
  - docs/specs/modules/harness-interactive.md
  - docs/specs/modules/harness-run-loop.md
  - docs/specs/modules/harness-ape-tools.md
new_spec_components:
  - docs/specs/modules/harness-workspace-tools.md
touched_goals:
  - goal-agent
  - goal-security
---

# PLAN-118 · 工作区工具与逐次审批

> **已取消 · 2026-12-13**　原型路线终止，未进入实施。下文是撤销前的草案，仅供追溯。新路线见[源码移植路线](../../../roadmaps/native-harness.md)。

## 0. 变更摘要

M2-B，前置 PLAN-117。用户可让模型在选定工作区读取、搜索、精确编辑文件，并逐次批准受限命令。CLI 和桌面使用同一审批语义。

## 1. 目标

- 四个工具通过实际注册入口产生可验证效果（AC-01）。
- 逐次授权、工作区边界及拒绝路径生效（AC-02）。
- 取消、超时和强杀后无残留或重复效果（AC-03）。

## 2. 架构方案

114 工具注册 → 参数和工作区校验 → 用户确认 → 分派前复查 → 宿主执行 → 结果及会话提交。相对路径以仓库根为准，Auto 模块简写相对 `harness/src/`。

## 3. 技术栈

Windows x64，Auto → Rust 原生构建，Python 进程级验收。使用宿主文件句柄、受控子进程和 117 的本地确认接口。

## 4. 需求分析与背景调查

[设计 014 §2–6.1](../../../designs/014-native-harness.md) · [M2-B 路线](../../../roadmaps/native-harness.md#m2) · PLAN-117 待交付的 `docs/specs/modules/harness-interactive.md` · [run-loop](../../../specs/modules/harness-run-loop.md) · [ape-tools](../../../specs/modules/harness-ape-tools.md)

调研基线为 auto-musk `52a442d`。M1 的 tools.ape 只接受无 host imports 的纯 ABC。backend/crates/musk/tests/tool_atoms.rs 有旧版目录约束用例。新宿主通过 114 注册接口接入，沿用 115 的执行序号和 117 的确认句柄。旧后端的审批存储不适用于新会话。

用户已确认按源码对照制定第二批计划。本文为 r1 草案，§5 的新增参数与阈值为拟定方案。实施范围限 auto-musk 的独立 harness、测试及相关规范。外部仓库作只读依赖，旧版发布切换归 M4。进入 work 前核对 PLAN-117 的落地哈希和 §5 依赖；本批此前计划的新增接口均为预期形态。

### DSH 源码映射与行为兼容矩阵

固定 `dsh-v0.2.2-rc.5`（`9c2670d3`）。下表是目标与差异决策，实测结论填入 §9。

| DSH 路径与符号 | Musk 落点 | 目标 | 取舍 |
|---|---|---|---|
| `packages/fs/tool-fs/src/read.ts` · `parseReadArgs` | tools/workspace.at（新增） | 部分复刻 | 限定工作区 UTF-8 文本与行区间 |
| `packages/fs/tool-fs-search/src/grep.ts` · `applyGrepTool` | tools/workspace.at · search（拟增） | 部分复刻 | 首批仅字面搜索 |
| `packages/fs/tool-fs/src/edit.ts` · `applyEditTool` | tools/approval.at（新增）与受控写入 | 自主替代 | 旧内容摘要和单次确认绑定 |
| `packages/shell/tool-pwsh/src/index.ts` · `apply` | harness/host/workspace_service.rs（拟增） | 自主替代 | 只开放经宿主登记的程序和参数模板 |

## 5. 详细设计

1. 显式启用 workspace 服务，根来自宿主选定的 cwd。read(path,offset,limit) 行号从 1 起；search(path,text) 按相对路径和行号稳定排序；edit(path,old,new) 只替换唯一非空命中；command(program,args) 接受服务配置中审核的绝对程序与固定参数模板。首批只支持普通 UTF-8 文件，拒绝二进制、畸形编码和空搜索。

2. 所有操作先按已授权工作区验证路径和权限。使用最终句柄身份及受限父目录复查，拒绝越界、重解析路径、意外别名及目标变换。搜索跳过受限目录。读搜按显式 profile 授权，编辑和命令始终逐次确认。APE 纯工具不能直接获得这些权限。

3. 确认展示相对路径、变更摘要或程序及完整参数。确认超时默认 60 秒，测试可缩短。令牌绑定运行、会话、turn、step、调用索引、规范参数、工作区身份及编辑前摘要，单次消费。仅接收活动客户端的本地确认，拒绝、超时、取消或无确认端都结算拒绝。恢复不复用旧确认。将 tool/call 意图与实际执行分开计数。

4. 写入在同目录暂存，提交前复核身份和内容，失败保留原件与清理记录。命令用固定 cwd、最小环境和独立进程树，禁止任意 shell 字符串。命令权限受可执行项及参数类型共同限制。输出总量上限 64 KiB，截断有标记，默认时限 30 秒；取消或超时回收后代。命令、写入均串行。

5. 114 的 APE 声明子集保持原样。宿主内建 command 的 args 单独允许有界字符串数组，并由注册项绑定专用校验器。工具结果按调用索引投影，拒绝、超时、取消、输出截断与执行失败都有显式字段。示例受限命令为固定程序的 --version 查询，禁止透传任意参数。

### 规范增量

- SD-01 `docs/specs/modules/harness-workspace-tools.md`，新增四种工具、授权边界与效果证据（AC-01、AC-02）。
- SD-02 `docs/specs/modules/harness-interactive.md`，由确认接口扩展为逐次审批与取消（AC-02、AC-03）。
- SD-03 `docs/specs/modules/harness-run-loop.md`，补充批准、拒绝和未知效果的投影（AC-02、AC-03）。
- SD-04 `docs/specs/modules/harness-ape-tools.md`，明确内建命令与纯 APE 工具的校验器及权限隔离（AC-01、AC-02）。

合入时在设计 014 §6.1 回填实际选择和保留差异，在路线 M2-B 回标本行及报告链接。

## 6. 测试设计

以下用例均待执行。T-02 新增 `tests/test_118_workspace_tools.py`，按 V 编号提供可独立运行的测试。使用隔离 home、工作区与运行目录，捕获真实进程退出、请求、事件及磁盘结果。实施完成后在 worktree 根目录执行以下命令。

```powershell
python harness/prepare.py
python tests/test_118_workspace_tools.py
```

核对 `harness/build/provenance.json` 与本次 `harness/build/musk-next.exe` 的哈希。回归逐个执行 `python <文件>`，范围为 `tests/test_108_native_harness.py`、`tests/test_109_agent_loop.py`、`tests/test_110_session_store.py`、`tests/test_111_ape_tools.py`、`tests/test_112_service_registry.py`、`tests/test_113_model_providers.py`、`tests/test_114_tool_registry.py`、`tests/test_115_agent_scheduling.py`、`tests/test_116_native_io_benchmark.py`、`tests/test_117_interactive_cli.py`。

- V-01 在独立临时工作区放入两份含中文的文件。读取指定行、搜索同一词、批准唯一替换，核对模型第二请求、真实磁盘哈希及换行。零命中、多命中、非法编码和超限逐项拒绝或截断。
- V-02 根外放置只读对照文件，验证读、搜、写、命令均无法触及。审批后替换目标或改正文，原确认失效。用模拟文件身份变化及 Windows 外部隔离夹具测路径复查，禁止在 worktree 创建链接。
- V-03 拒绝、过期、重复按确认、交换会话、模型正文伪造确认、headless 无确认端，外部效果均零。强杀在已写入未记录结果处，重开返回未知结果，文件不再编辑。
- V-04 批准受控测试程序输出工作目录并写计数 1。未注册程序、参数不合模板零启动。另用可控子进程测超时、取消和输出超限，核对后代已退出、句柄释放和下一请求中的唯一结果。

**V-05 双端对照。** 用同样的临时文本、区间和精确替换跑 DSH 文件工具及 Musk，核对命中与修改后字节；逐次确认和进程约束做本机负控。 用 `git -C D:/github/deepseek-harness show 9c2670d3:packages/fs/tool-fs/src/read.ts` 核对入口。基于固定提交的隔离副本运行，记录实际命令、版本、输入、原始输出摘要和归一化差异。按设计 §6.1 比较，禁止以当前 alpha 检出代替 RC。上游无法执行时记录阻塞和替代验证，只对实跑行为给出兼容结论。

## 7. 验收标准

- AC-01 四个工具通过实际注册入口产生可验证效果（V-01、V-04）。
- AC-02 逐次授权、工作区边界及拒绝路径生效（V-02、V-03）。
- AC-03 取消、超时和强杀后无残留或重复效果（V-03、V-04）。
- AC-04 复审独立核对 V-05 与全部差异，逐项标记已验证、未测或暂缓。合入负责人核验落地代码、规范增量、回归结果及报告。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-118/auto-musk`，分支 `plan-118-dev`。按 T 编号登记同名任务。定型由核心负责人完成，Flash 指 DeepSeek Flash，可按已冻结输入独立派工。

- [ ] T-01 派工=核心负责人先定型，前置 PLAN-117。冻结能力清单、审批状态和 Windows 文件身份/进程回收探针，用 117 的本地确认端证明授权不可跨调用复用；把样例、命令和决策写入 §9（owner_stage: work，AC-01–04）。
- [ ] T-02 派工=Flash，前置 T-01。在 `tests/test_118_workspace_tools.py` 编写 V-01–04 的输入与断言，收集 V-05 对照输入并记录两端启动参数。先用错误输入验证断言能捕获错误，并记录当前实现缺失的行为（owner_stage: work，AC-01–04）。
- [ ] T-03 派工=核心负责人，前置 T-01、T-02。新增 tools/workspace.at 与 host/workspace_service.rs，接入注册表，实现真实读搜、受控写与命令执行（owner_stage: work，V-01、02，AC-01、02）。
- [ ] T-04 派工=核心负责人，前置 T-03。新增 tools/approval.at 并接 117 终端和 115 提交者，完成确认复查、拒绝、超时、取消及效果恢复（owner_stage: work，V-01–04，AC-01–03）。
- [ ] T-05 派工=Flash 整理并执行，核心负责人核签，前置 T-04。完成 §5 规范增量、§6 回归与 V-05，记录产物哈希、实测及偏差（owner_stage: work，AC-01–04）。
- [ ] T-06 派工=独立复审，前置 T-05。绑定提交与当前修订，独立复验 V-01–05，在批准和执行间更换受控文件，独立重放确认、取消命令并检查子进程及根外对照文件，出具正式结论（owner_stage: review，AC-01–04）。
- [ ] T-07 派工=合入负责人，前置 T-06 通过。按 AGENTS.md 在 rebase 前后运行 wt-guard，快进合入并核对落地树；复验受影响用例，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，原 r1 草案依用户决定撤销。实施、复审与合入均未发生，后续无任务。

## 10. 待澄清事项

T-01 由宿主负责人确定可验证的 Windows 写入与批准绑定方案和首批程序模板。无法约束的模板不注册，须至少有一个实用受限命令与受控验收程序通过公开入口。
