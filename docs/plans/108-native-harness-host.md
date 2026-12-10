---
plan_id: PLAN-108
status: drafting
feature_name: 原生 Harness 启动、profile 与服务生命周期
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-10
plan_revision: 1
current_step: 0
total_steps: 5
supersedes_spec_components: []
new_spec_components:
  - docs/specs/modules/harness-host.md
touched_goals:
  - goal-agent
---

# PLAN-108 · 原生 Harness 启动与 profile

## 0. 变更摘要

建立独立 `harness/` 源包和可执行的 Windows 原生 CLI，交付启动和配置解析、受检服务组装及释放。后继计划从这个入口接入模型、日志和 APE。

## 1. 目标

- 从新的 Auto `.at` 源重新构建可独立启动的发行形态，并验证 Rust 桥接。
- 给一条公开的开发期命令提供可复现、可诊断的 profile 组装行为。
- 原有 Musk 可执行文件、标准配置根、端口和仓库数据仍从原入口工作。新程序仅消费自己的显式或独立默认目录。

## 2. 架构方案

`musk-next argv → 解析有效 Atom Profile → 验证服务依赖图 → 激活 → 启动就绪 → 逆序释放`。业务代码消费已解析服务，测试通过相同入口选择可观察的本地服务。先选择运行目标和入口，再建缺省模型、工具和存储的接缝。

## 3. 技术栈

计划新增 `harness/pac.at`、`harness/src/main.at`、`harness/src/profile/`、`harness/src/host/` 和 Windows 构建/运行检查。具体 Cargo 宿主路径以 T-01 证据为准。复用 Auto 的静态 Atom 和可验证的 Auto → Rust 路径。Rust 负责参数与平台 I/O 桥接，Auto 源持有 profile 规则和生命周期。

## 4. 需求分析与背景调查

[设计 §1–3](../designs/014-native-harness.md) · [M1 路线](../roadmaps/native-harness.md#m1--windows-原生-headless-闭环) · [DSH 组装源码](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/boot/app-boot/src/profile.ts)

设计基线时 `backend/Cargo.toml` 只有旧 Musk 成员，`front/ace/pac.at` 面向既有 UI。旧 Rust `serve` 使用当前服务和工作区约定。当前机器 `auto build --help` 支持 `-d`、`--scene core`、`-r rust`。`auto trans --help` 暴露单文件转译。已有帮助信息尚未证明新 CLI 的多模块原生链接。源级调查和计划起草已获授权，实施由后续 work 发起，只写 auto-musk。Windows 为本计划验证平台。

## 5. 详细设计

开发期命令约定为 `musk-next --help` 与 `musk-next --home <dir> --profile <name> [--overlay <file>] inspect-config`。首版 profile 分三层，内置、用户具名 profile、显式 overlay。按稳定 ID 整条替换。配置解码后检查版本、未知必需字段、重复、缺失依赖和环，错误发生时激活计数为零。有效配置输出来源和实现 ID，并遮蔽秘密值。

成功启动后按逆拓扑顺序停止。中间激活失败只释放此前成功启动的实例，每个实例释放一次。退出码与结构化诊断区分无效配置、编译/平台缺口和启动失败。headless 运行期进程不寻找旧 Musk 配置或监听端口。`inspect-config` 输出解析结果，不激活服务。生命周期用真实构建产物的受控测试入口验证。

### 规范增量

| ID | 目标 | 前后行为 | 验收 |
|---|---|---|---|
| SD-01 | `docs/specs/modules/harness-host.md` | 新版包和命令从无到具备独立运行、配置根及归因 | AC-01、02 |
| SD-02 | 同上 | 定义整条覆盖、失败零激活和逆序释放 | AC-02、03 |

完成后更新 M1 对应路线状态与设计的实际构建入口，保留旧版规范的历史定位。

## 6. 测试设计

| 用例 | 入口、检查和反例 | AC / owner_stage |
|---|---|---|
| V-01 | T-01 首试 `auto build -d harness --scene core -r rust`。需要时走已证实的 Auto 生成加 Cargo 入口。冻结完整构建命令、工具链和产物哈希，将可执行文件放入仓外临时目录，由清理过 Auto、Node 和 daemon 环境的子进程执行 `--help` 与 `inspect-config`。在临时验证副本变更一项 Auto 配置行为并重新生成，观察独立产物的输出确实改变 | AC-01 / work |
| V-02 | 执行 `inspect-config`，同一 ID 三层选择第三层整条值，一层内重复、未知必需字段、缺服务和依赖环分别报确定性错误。以保留旧字段的深合并为负控，证明整条替换 | AC-02 / work |
| V-03 | 原生测试入口启动 A→B→C，成功关闭顺序 C→B→A。让 B 准备失败，观察 A 释放一次、C 未启动、无进程残留。录入无效图验证无任何准备记录 | AC-03 / work |
| V-04 | 以显式隔离目录执行新旧命令的无模型冒烟，比较旧配置/会话根前后快照，检查新程序未开启监听。复核固定产物身份与原始结果 | AC-04 / review |

所有用例未执行。脚本由 T-04 固定为仓内可重放入口。

## 7. 验收标准

- [ ] AC-01 Windows 上得到源自 Auto 的独立原生产物，仓外可以运行。回执包含精确命令、依赖、源文件和二进制证据。
- [ ] AC-02 profile 解析和诊断覆盖成功与拒绝条件，确定性来自实际有效配置输出。
- [ ] AC-03 启动失败和关闭路径的资源顺序由真实实例事件验证。
- [ ] AC-04 新旧安装和数据可并存，最小 CLI 启动无外部运行时、无监听服务。

## 8. 执行步骤

计划 worktree `D:/autostack/.wt/musk-108/auto-musk`，分支 `plan-108-dev`。工作开始时将 T-01–T-05 登记到可用的任务跟踪器。

- [ ] T-01 校验 Auto 标量、结构数据、错误传递和 CLI I/O 的原生构建链，冻结生成/链接命令与最小回执（owner_stage: work，V-01）。
- [ ] T-02 依赖 T-01，建立新包、参数和独立配置入口，完成 profile 校验与脱敏输出（owner_stage: work，V-01、02）。
- [ ] T-03 依赖 T-02，接上显式服务依赖与逆序释放，提交可注入准备失败的原生用例（owner_stage: work，V-03）。
- [ ] T-04 依赖 T-03，提供一个构建、隔离执行和复核环境的可重放入口，记录使用方法（owner_stage: work，V-01–04）。
- [ ] T-05 依赖 T-04，独立复验固定提交、原生产物、负控和现行规范差异（owner_stage: review，AC-01–04）。

## 9. 复审记录

- stage: new，PLAN-108 r1，outcome: pass，next: work。依据设计 §1–3、M1 和上述 DSH 冻结提交。当前记录只证明计划可开工。

## 10. 待澄清事项

T-01 由 work 确定实际多模块构建入口。如果 Auto → Rust 支持的接口无法形成独立产物，提交最小复现、已尝试入口和候选边界，请求明确的上游切片。依赖该产物的工作以 V-01 回执为开工条件。
