---
plan_id: PLAN-108
status: drafting
feature_name: 原生 Harness 启动、profile 与服务生命周期
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-10T18:52:10+08:00
plan_revision: 2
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

r2 将已验证的多模块构建路径作为首选，补齐命令、配置样例、启动正反例和逐项派工。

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

设计基线时 `backend/Cargo.toml` 只有旧 Musk 成员，`front/ace/pac.at` 面向既有 UI。旧 Rust `serve` 使用当前服务和工作区约定。r1 复核在当前机器以 `auto rust main.at` 生成两个 Auto 模块，记录 A2R 派发 1 次、旧路径 0 次，经 `rustc` 链接后从与源码无关的目录运行，退出 0 并输出 `value:42`。该证据覆盖多模块标量程序，上游用例位于 auto-man 的 `crates/auto/tests/plan982_rust_multifile_cli.rs`。CLI 参数、结构数据、错误传递和宿主桥接由 T-01 继续验证。实施只写 auto-musk，验收平台为 Windows。

## 5. 详细设计

### 构建入口与探针

先在新的临时工程目录写入两个文件。该探针采用上游多模块入口，真实应用的构建脚本在 T-01 补齐宿主桥后冻结。

```at
// main.at
use util.twice
fn main() int { return twice(21) }
```

```at
// util.at
pub fn twice(n int) int { return n * 2 }
```

```powershell
$env:AUTO_ACE_RUST = 'ace'
$env:AUTO_ACE_RUST_PROOF = Join-Path (Get-Location) 'proof.json'
Remove-Item Env:AUTO_ACE_CANDIDATE, Env:AUTO_ACE_SCRIPT_SYS -ErrorAction SilentlyContinue
auto rust main.at
rustc --edition 2021 rust/src/main.rs -o native-probe.exe
```

在探针专用子进程设置上面的环境，逐条检查退出码。断言 `proof.json` 的 `engine=a2r`、`a2r_dispatches>=1`、`legacy_dispatches=0`。复制产物到独立目录后执行，应退出 0 且 stdout 为 `value:42`。把 `twice(21)` 改为 `twice(22)`，重新生成并验证 `value:44`，使旧产物无法蒙混通过。

随后同一构建链编译最小 CLI 桥接探针。传入字符串 `你好` 和数值 `21`，断言它们经宿主参数接口到达 Auto，结构化输出包含 `{"text":"你好","value":42}`。缺参数应返回 `bad_args`、退出 2。T-01 交付完整 argv、Auto 二进制版本/哈希、编译特性、生成文件、链接命令、产物哈希和原始输出。若生产 CLI 需要 Cargo 宿主壳，记录其最小依赖及 `.at` 变更可观察的负控。桥接缺口经最小复现交定型人，T-02 以确认的构建入口为前置。

### Profile 与启动入口

`musk-next --help` 退出 0。`musk-next --home <dir> --profile <name> [--overlay <file>] inspect-config` 输出一个经脱敏的有效配置 JSON。Windows 默认独立根为 `%LOCALAPPDATA%/AutoMuskNext`，验收一律传显式 `--home`。配置依次读发行内置、`<home>/profiles/<name>.at` 与显式 overlay。Atom 文件以 `schema`、`services` 表达，服务项以 `id`、`provider`、`requires`、`settings` 为字段。集成测试内置三个具名 fixture 服务，真实 CLI 和 fixture 使用同一解析、准入和启动路径。例如下面的 profile 包含两个服务覆盖项。

```at
schema: "musk.profile/v1"
services: [
  { id: "B", provider: "test.service", requires: ["A"], settings: { label: "profile", token_env: "MUSK_FIXTURE_KEY" } },
  { id: "C", provider: "test.service", requires: ["B"], settings: { label: "third" } }
]
```

内置为 A、B、C 的依赖链。overlay 只提供 B 的完整条目，`requires=["A"]`、`settings={label:"overlay"}`。期望 B 的 `source` 为 `overlay`、`provider` 为 `test.service`，旧 `token_env` 不出现在 B 的有效配置中。无 overlay 时，有效配置可以保留 `token_env` 的引用名，输出始终不包含测试秘密的值。重复 ID 只在同层拒绝。坏 schema、未知必需字段、缺少依赖和依赖环均退出 2，错误 JSON 提供 `code` 与 `id` 或环成员。固定代码分别为 `bad_schema`、`unknown_field`、`duplicate_id`、`missing_dependency`、`dependency_cycle`。

`inspect-config` 的启动计数始终为零。使用同一个原生测试构建执行 `musk-next --home <dir> --profile <name> [--overlay <file>] start --once` 验证实际激活路径。该子命令组装、发出 `host.ready`、立即正常关闭并退出，供 109 共用的宿主入口验证。fixture 记录单次实例的 `start:<id>`、`fail:<id>`、`stop:<id>`，每个事件为一行，观察同一套服务组装器的实际调用。失败时 stderr 输出单条诊断 JSON。

成功日志的固定顺序为 `start:A,start:B,start:C,host.ready,stop:C,stop:B,stop:A,host.closed`，退出 0。让 B 的 fixture 准备失败，日志为 `start:A,fail:B,stop:A`，没有 ready 或 C 的记录，退出 1，诊断 `service_start_failed` 且 `id=B`。失败的 B 负责回收自己尚未交给宿主的资源，fixture 在进程退出前断言资源计数归零，避免依赖 Windows 进程退出时的清理。无效依赖图在任何 `start` 之前退出 2。程序退出后以子进程和监听端口记录验证前台启动未留下资源，旧 Musk 的配置/会话根由前后名单和摘要验证。

### 规范增量

| ID | 目标 | 前后行为 | 验收 |
|---|---|---|---|
| SD-01 | `docs/specs/modules/harness-host.md` | 新版包和命令从无到具备独立运行、配置根及归因 | AC-01、02 |
| SD-02 | 同上 | 定义整条覆盖、失败零激活和逆序释放 | AC-02、03 |

完成后更新 M1 对应路线状态与设计的实际构建入口，保留旧版规范的历史定位。

## 6. 测试设计

| 用例 | 入口、检查和反例 | AC / owner_stage |
|---|---|---|
| V-01 | 按 §5 真正生成、独立链接和执行双模块探针，比较 42/44 和生成证明。另跑 Unicode 参数、结构化结果、错误退出样例。将 CLI 产物放到仓外、没有 Auto/Node/daemon 依赖的验证环境执行约定命令 | AC-01 / work |
| V-02 | 执行 §5 的 `inspect-config`，检查 B 整条覆盖、无落入旧 token 字段、来源、无秘密值和零启动。坏 schema 等五类各自验证退出码与诊断字段 | AC-02 / work |
| V-03 | 运行 §5 的 `start --once`，分别断言成功、B 准备失败和无效图的确切事件顺序、退出码、无重复释放、无残留进程和监听端口 | AC-03 / work |
| V-04 | 以显式隔离目录执行新旧命令的无模型冒烟，比较旧配置/会话根前后快照，检查新程序未开启监听。复核固定产物身份与原始结果 | AC-04 / review |

V-01 的双模块 `42` 对照在 r1 复核中实测通过，其他 r2 用例待执行。构建、生成、冷链接及负控重生成走显式准备/构建验证入口，普通用例只消费已绑定来源和哈希的二进制。由 T-04 提交独立的可重放命令和逐例计时，按现有规约每个新增普通用例（含包装器）不超过 10 秒。

## 7. 验收标准

- [ ] AC-01 Windows 上得到源自 Auto 的独立原生产物，仓外可以运行。回执包含精确命令、依赖、源文件和二进制证据。
- [ ] AC-02 profile 解析和诊断覆盖成功与拒绝条件，确定性来自实际有效配置输出。
- [ ] AC-03 启动失败和关闭路径的资源顺序由真实实例事件验证。
- [ ] AC-04 新旧安装和数据可并存，最小 CLI 启动无外部运行时、无监听服务。

## 8. 执行步骤

计划 worktree `D:/autostack/.wt/musk-108/auto-musk`，分支 `plan-108-dev`。开工时把每个任务的派工、前置、V 编号和证据位置登记到可用的任务跟踪器。Flash 指可交给 DeepSeek Flash，先定型指项目负责人或资深工程师确认接口和判据，独立复审使用不同于实施的复审上下文。

- [ ] T-01 派工=Flash 可直接执行探针，先定型人签收桥接。按 §5 跑 42/44、参数/返回与错误正反例，交原生构建入口和命令回执。须新增上游行为时交最小复现（owner_stage: work，V-01）。
- [ ] T-02 派工=Flash，前置 T-01 的桥接回执。建立 `harness/` 包和独立配置根，实现 §5 命令、profile 校验及脱敏输出（owner_stage: work，V-01、02）。
- [ ] T-03 派工=Flash，前置 T-02。实现共享 host 启动/释放和 `start --once`，以同一二进制验证三条时序（owner_stage: work，V-03）。
- [ ] T-04 派工=Flash，前置 T-03。提交独立准备与验收入口，记录隔离证据、逐例时间及产物 SHA-256（owner_stage: work，V-01–04）。
- [ ] T-05 派工=独立复审，前置 T-04。用固定提交重跑构建来源正反例、启动时序和旧根隔离，核对现行规范差异（owner_stage: review，AC-01–04）。

## 9. 复审记录

- stage: new，PLAN-108 r1，outcome: pass，next: work。依据设计 §1–3、M1 和上述 DSH 冻结提交。当前记录只证明计划可开工。
- stage: new，PLAN-108 r2，outcome: pass，next: work T-01。依据用户确认的开工审计修复范围、r1 锚定提交 `0914286` 与本次 §5–8。先签收构建与宿主桥接回执，再交下游任务。

## 10. 待澄清事项

T-01 的执行人先跑已证实的多模块入口。结构数据、参数或错误经桥传递不成立时，定型人依据最小复现确认可支持的宿主方案或产生上游依赖。T-02 及 109 以签收的 V-01 回执为前置。
