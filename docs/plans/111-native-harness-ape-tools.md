---
plan_id: PLAN-111
status: drafting
feature_name: APE 工具扩展与原生 headless 闭环
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-10
plan_revision: 1
current_step: 0
total_steps: 6
supersedes_spec_components: []
new_spec_components:
  - docs/specs/modules/harness-ape-tools.md
touched_goals:
  - goal-agent
  - goal-security
---

# PLAN-111 · APE 工具与首个原生闭环

## 0. 变更摘要

通过真实 APE 包运行两个可替换的 Auto 工具实现，串联原生 CLI、流式模型、权限、会话日志与重启恢复。输出 M1 的可复现进程与资源证据。

## 1. 目标

- 相同 CLI 和模型脚本通过 profile 选中 APE 工具 A 或 B，模型收到各自的实际结果。
- 工具未被授权、版本不符、参数非法、预算失败等情况产生可观察的归一化结果。取消和撤权能阻止尚未分派的调用。
- 使用独立二进制完成工具调用、第二请求、退出和新进程续跑。

## 2. 架构方案

`Profile → ApeHostSdk / PackageStore 验签与准入 → ToolRegistry → Step 工具快照 → 校验参数和当前授权 → 有限 AV 执行 → 提交结果 → 下一次模型请求`。宿主持有审查、预算与会话顺序。APE 包承载声明和执行代码。

## 3. 技术栈

在 `harness/src/tools/` 新增 Musk 的 APE 接线、开发期扩展点和测试。复用当前 APE 安装、活动目录与授权机制，以及可验证的 Auto → ABC 路径。拟发布开发期纯工具点 `harness.tool/v1`。两个预编译测试包分别有固定身份与不同预期输出，生成指令进入回执。M1 使用 Windows 原生产物。

## 4. 需求分析与背景调查

集成前置为 109 的 tool-call/取消契约与 110 的磁盘验收。APE 探针可先当独立研究执行，不并行修改公共内核。auto-lang 已交付 `ApeHostSdk::open`、`ExtensionRegistry::register` 与按宿主安装。源码中 `compile_text_str_abc` 为公开编译函数，`TextStrCodeProvider` 的 load/call 仍是 crate 内部。现有 `DiffProviderRunner` 的公开接口承载编辑器领域语义，独立 Musk 应核对通用桥接可行性。

范围为 auto-musk 新包、夹具与测试。发现上游新接口需求时提交最小复现与依赖，另立 auto-lang 切片。Musk 的验收通过真实 ABC 运行闭合。

[设计 §5–6](../designs/014-native-harness.md#5-ape-承接-dsh-扩展能力) · [M1 路线](../roadmaps/native-harness.md#m1--windows-原生-headless-闭环) · [DSH 工具流水线](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/docs/tool-execution-pipeline.zh.md)

## 5. 详细设计

宿主检验贡献点、负载、声明 schema、标识和版本。模型只看当前获准且在 step 快照内的工具及参数形状。实际调用前复查身份、授权与版本，并在进入 AV 前校验输入。候选执行边界为 `main(input str) str`，以有界 JSON 输入输出表达纯工具调用。返回体和错误做结构化规范化并对齐 call ID。插件仅收到该调用 data 和有限的燃料/内存/取消条件，宿主文件、进程、网络和密钥接口不可访问。两个不同包通过相同逻辑工具名对外公开，profile 选择时须显式选择一个有效提供方。冲突配置在步启动前诊断。

工具调用只使用 109/110 的同一结算链。首版安装本地、显式授权的包，冷启动按需激活。撤权后实际分派要求失效。版本快照、输入字节、结果字节与失败原因有界可观测。覆盖真实包目录、声明、已授权代次和 ABC 哈希，保证不是宿主夹具替执行。

### 规范增量

| ID | 目标 | 前后行为 | 验收 |
|---|---|---|---|
| SD-01 | `docs/specs/modules/harness-ape-tools.md` | Agent 循环接通可独立替换的真实 APE 工具贡献、安装准入和 profile 选择 | AC-01、02 |
| SD-02 | 同上 | 明确步快照、复查权限、有界执行、结果和恢复合同 | AC-02、03、04 |

完成后回标 M1 的实际 ABI、执行能力和测量收据。

## 6. 测试设计

| 用例 | 真实入口与区分证据 | AC / owner_stage |
|---|---|---|
| V-01 | 用 Auto 编译两个工具包，独立 home 通过新 Musk 安装、授权和选用。捕获实际出站 tool schema、AV 执行计数和第二模型请求。替换包但保持相同 prompt、逻辑工具名和脚本，断言第二请求从 A 的结果切为 B 的结果 | AC-01 / work |
| V-02 | 注入错版、错误宿主、损坏包内容、未授权、重复工具名与无效参数，检查拒绝发生的真实阶段与执行体计数。步开始后撤权或者取消时，尚未分派的调用不得执行 | AC-02 / work |
| V-03 | 受控插件耗尽预算或返回超限/错误结果，在真实 AV 路径观察有界结算。重复 call ID 和旧冻结包不能被另一个执行实例代替。不提交模型可见的部分结果 | AC-03 / work |
| V-04 | 启动新 CLI 进程，完成两次模型请求、关闭，再从同一 home/session 启动下一进程。跨进程检查成功记录、工具结算、第二次请求和续跑历史。采用 110 的中断复放用例验证已完成的工具不重跑 | AC-03、04 / work、review |
| V-05 | 独立发行件用固定 fixture 做前台进程树采样，记录冷启动/首事件、峰值、产物/依赖字节与长历史恢复。记录 DSH/Pi 的版本、相同工作量或未必可比的原因。使用已有 DSH 基准作查证入口，每项缺失明示 | AC-04 / work、review |

全部未执行。回执保留包摘要、执行计数、申请/撤销事件、两次模型请求、续跑、命令及测量原始样本。对照不具备时可报告 M1 原生数据，产品性能对照仍由 M3 收口。

## 7. 验收标准

- [ ] AC-01 同一原生产物对两个真实受检 ABC 包执行不同结果，CLI 和模型请求证据同时存在。
- [ ] AC-02 安装、参数和执行阶段各自的拒绝条件可分辨，权限和版本验证约束实际分派。
- [ ] AC-03 受控超限、取消及重启产生确定结算。模型历史反映唯一结果。
- [ ] AC-04 M1 闭环和初始资源测试可重放，明确可比对照、数值和缺失项。

## 8. 执行步骤

计划 worktree `D:/autostack/.wt/musk-111/auto-musk`，分支 `plan-111-dev`。开工时登记 T-01–T-06。

- [ ] T-01 实证当前 APE 公开入口、ABC 实际字节和工具 ABI。记录允许的调用面与预算。缺公开能力则交上游复现和依赖（owner_stage: work，V-01、02）。
- [ ] T-02 依赖 T-01 和 109，接线包准入、权限与工具注册，交付两个可替换包及构建入口（owner_stage: work，V-01–03）。
- [ ] T-03 依赖 110 和 T-02，执行完整端到端和进程重启，保留真实会话/模型证据（owner_stage: work，V-01–04）。
- [ ] T-04 以独立二进制执行 M1 最小资源基准，包括可比对照与尚未取得的数据（owner_stage: work，V-05）。
- [ ] T-05 独立复验两个包、宿主权限、调用次数、重启与可重放测量（owner_stage: review，AC-01–04）。
- [ ] T-06 验证模块 Spec 与冻结产物落地，汇总 M1 回执和后续未立项能力（owner_stage: merge，SD-01、02）。

## 9. 复审记录

- stage: new，PLAN-111 r1，outcome: pass，next: work after PLAN-109 and PLAN-110，T-01 的独立探针可提前。证据基于设计、DSH 固定基线与 APE 当前 API 走读。

## 10. 待澄清事项

T-01 由 work 确认 Auto 工具公开执行入口。若窄桥无法通过当前公开或可稳定复用的 API 构建，交类似 `str → str` 的最小工作样本、工具异常与跨宿主验证建议给上游，再接回 M1。M1 结论至少要求真实 APE 路径和第二次模型请求。
