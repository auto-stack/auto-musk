---
plan_id: PLAN-111
status: archived
completion_kind: delivered
cleanup_state: cleaned
feature_name: APE 工具扩展与原生 headless 闭环
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-12T21:10:00+08:00
plan_revision: 6
current_step: 6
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

r2 先验证包声明准入和公开 ABC 执行链，定义有证据的阻塞分支。实际 APE 产品接线在公开路径签收后开始。

## 1. 目标

- 相同 CLI 和模型脚本通过 profile 选中 APE 工具 A 或 B，模型收到各自的实际结果。
- 工具未被授权、版本不符、参数非法、预算失败等情况产生可观察的归一化结果。取消和撤权能阻止尚未分派的调用。
- 使用独立二进制完成工具调用、第二请求、退出和新进程续跑。

## 2. 架构方案

`Profile → ApeHostSdk / PackageStore 验签与准入 → ToolRegistry → Step 工具快照 → 校验参数和当前授权 → 有限 AV 执行 → 提交结果 → 下一次模型请求`。宿主持有审查、预算与会话顺序。APE 包承载声明和执行代码。

## 3. 技术栈

在 `harness/src/tools/` 新增 Musk 的 APE 接线、开发期扩展点和测试。复用当前 APE 安装、活动目录与授权机制，以及可验证的 Auto → ABC 路径。拟发布开发期纯工具点 `harness.tool/v1`。两个预编译测试包分别有固定身份与不同预期输出，生成指令进入回执。M1 使用 Windows 原生产物。

## 4. 需求分析与背景调查

集成前置为 109 的 tool-call/取消契约与 110 的磁盘验收。APE 探针可在独立目录先执行。auto-lang 的 `ApeHostSdk::open`、`ExtensionRegistry::register` 与宿主安装已公开。`compile_text_str_abc` 是公开编译函数，`TextStrCodeProvider` 的 load/call 在 crate 内部，`DiffProviderRunner` 的公开输入输出属于编辑器领域。进一步核实 `crates/auto-ape/src/pkg.rs::Contribution::verify_decl` 还有固定扩展点清单，当前未列 `harness.tool/v1`。仅注册同名宿主扩展点不能使 manifest 通过 `pack_apepkg`。公开接入要分别验证包声明和有界 ABC 执行。

范围为 auto-musk 新包、夹具与测试。发现上游新接口需求时提交最小复现与依赖，另立 auto-lang 切片。Musk 的验收通过真实 ABC 运行闭合。

[设计 §5–6](../../../designs/014-native-harness.md#5-ape-承接-dsh-扩展能力) · [M1 路线](../../../roadmaps/native-harness.md#m1--windows-原生-headless-闭环) · [DSH 工具流水线](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/docs/tool-execution-pipeline.zh.md)

## 5. 详细设计

### T-01 公开执行探针

新增独立验证程序 `harness/probes/ape-public/`，自身只依赖公开 API，不修改 auto-lang 或 108–110 的共享运行时。准备阶段以如下入口生成/编译探针和两份 APE 包，签收时记录确切依赖提交、feature `auto-ape/av`、命令和产物哈希。实例运行只读取准备结果。

```powershell
cargo build --offline --manifest-path harness/probes/ape-public/Cargo.toml --target-dir <scratch>/target
<scratch>/target/debug/musk-ape-public-probe.exe prepare --out <scratch>/packages
<scratch>/target/debug/musk-ape-public-probe.exe verify --root <scratch>/home --packages <scratch>/packages
```

准备 A/B 的 Auto 源分别返回下列结果（B 将 `M1-A` 改为 `M1-B`），输入始终使用 109 的 `{"text":"你好"}`。

```at
fn main(input str) str { return "{\"text\":\"M1-A\"}" }
```

| 阶段 | 公开入口与检查 | 预期结果或交接 |
|---|---|---|
| 真实生成 | `auto_ape::av::compile_text_str_abc` 分别编译 A/B，记录源与 ABC 的 SHA-256 | 不同源对应不同字节。准备阶段可借公开 AV 核验与执行入口单独验证已生成的 `str → str`，该结果只证明字节码执行 |
| 新点准入 | 给 manifest 使用 `ape.plugin/v2`、host `musk-harness`、point `harness.tool/v1`、`payload=abc`，经 `ExtensionRegistry::register` 与 `pack_apepkg` 验证。A/B 使用不同 package ID `musk-probe-a`、`musk-probe-b`，贡献 ID 均为 `probe`，选择键为 `.musk-probe-a` 和 `.musk-probe-b` | 在当前白名单上预期得到 `Error::Compatibility("harness.tool/v1")`。记录首次拒绝、原始诊断和最小 manifest。另用已支持的 `tool.command/v1` 做打包、安装与目录读取对照，只证明现有包 API 可用 |
| 安装/取回 | 新点获支持后，用 `ApeHostSdk::open` 注册允许 ABC 的宿主点。`sideload` 后分别调用 `revoke`、`authorize`，通过 `select_contribution` 核对每次的目录状态和拒绝。授权后按点和独立选择键取回，检查 package ID、贡献 ID、活动代次和 digest。`PackageStore::read_contribution_payload` 读取已安装字节 | 取回的包、代次和哈希与准备证据一致。撤权返回拒绝且不可获得可执行贡献。重开同一 host 后仍能区分 A 与 B |
| 真实执行 | 已准入的字节经过公开的受限加载/执行路径，例如经公开的 `ace_av_core` 有界解码、所有者/签名验证和文本执行，经复审确认能维持 §5 的宿主隔离。新进程依次实测 A/B、非法载荷、撤权后分派 | 分别输出 `{"text":"M1-A"}`、`{"text":"M1-B"}`，负控执行数 0。必须使用从已安装包读取的字节，记录调用次数、预算和类型检查证据 |

`verify` 只在四阶段的正例和拒绝判据都满足时退出 0。当前源码的预期分支为 `ape_public_path_blocked`、退出 3，并输出失败阶段和可复现输入。负责人以这份收据安排上游清单/公开接入切片，再冻结实际消费的 auto-lang 版本。用已支持点的对照或直接 AV 执行成功，不能关闭新点验收，也不能作为 T-02 的开工凭证。

### 工具选择与分派边界

模型侧工具名为 `probe`，输入 schema 为 `{"type":"object","properties":{"text":{"type":"string"}},"required":["text"],"additionalProperties":false}`，返回 JSON 对象含必需的字符串 `text`。profile 对同一逻辑名显式选择唯一 `(package_id, contribution_id, selector)`。即使 APE 将新安装的包标为已授权，Musk 仍要求显式绑定才会公布工具。步快照绑定 package ID、贡献 ID、版本、活动代次、digest 和 schema。同名多提供方在步启动前报告 `tool_provider_conflict`。fixture 是本地开发包，包文件完整性必查，签名策略由隔离宿主 profile 显式选择。

工具调用使用 109/110 的同一结算链。在 AV 分派准入时重读授权及活动代次，并与快照和摘要比较。撤权提交在这次重读之前时返回 `tool_revoked`，变更代次返回 `tool_generation_changed`，执行计数仍为 0。已有准入的调用使用所固定版本及宿主取消令牌。未授权返回 `tool_not_authorized`，参数或结果不符合 schema 分别返回 `bad_tool_args` 或 `bad_tool_result`。参数和结果各限 64 KiB。fixture 默认 AV fuel 250000 步、32 层调用帧、1 MiB slot、250 ms 执行预算，资源耗尽归 `tool_budget_exhausted`。由 T-01 逐一确认公开适配能设置这些限制。闭包 profile 入口为 `main(input str) str`，插件只持有本次参数，禁用宿主导入、外部导入、全局和初始化。预算失败、取消和坏结果按 109 的唯一调用结果结算。

### 规范增量

| ID | 目标 | 前后行为 | 验收 |
|---|---|---|---|
| SD-01 | `docs/specs/modules/harness-ape-tools.md` | Agent 循环接通可独立替换的真实 APE 工具贡献、安装准入和 profile 选择 | AC-01、02 |
| SD-02 | 同上 | 明确步快照、复查权限、有界执行、结果和恢复合同 | AC-02、03、04 |

完成后回标 M1 的实际 ABI、执行能力和测量收据。

## 6. 测试设计

| 用例 | 真实入口与区分证据 | AC / owner_stage |
|---|---|---|
| V-01 | 先记录公开探针的 A/B 真实生成、安装、取回、执行或具名阻塞。完整验收再通过新 Musk 独立 home 安装、授权及切换 A/B，比较实际 schema、AV 执行计数与第二模型请求。两次仅变更 provider | AC-01 / work |
| V-02 | 注入错版、错误宿主、损坏包内容、未授权、重复工具名与无效参数，检查拒绝阶段与执行计数。步快照后设置握手，让撤权提交或取消先于分派准入，断言执行仍为 0 | AC-02 / work |
| V-03 | 受控插件耗尽预算或返回超限/错误结果，在真实 AV 路径观察有界结算。重复 call ID 和旧冻结包不能被另一个执行实例代替。不提交模型可见的部分结果 | AC-03 / work |
| V-04 | 启动新 CLI 进程，完成两次模型请求、关闭，再从同一 home/session 启动下一进程。跨进程检查成功记录、工具结算、第二次请求和续跑历史。采用 110 的中断复放用例验证已完成的工具不重跑 | AC-03、04 / work、review |
| V-05 | 用预制 CLI、同一 loopback fixture、固定 150 个已结算无工具轮次（1050 条历史事件）做单独测量。准备阶段生成并校验同一份日志 fixture。连续五次使用新进程和新运行目录，记录首次事件、进程树峰值工作集、产物及依赖字节、`inspect` 恢复耗时和 OS 缓存条件，保留逐次样本。可比的 DSH/Pi 记录版本与任务口径，缺失项明示 | AC-04 / work、review |

全部待执行。显式准备包括编译 CLI、生成 ABC、打包和绑定产物。新增普通用例及包装器各在 10 秒内完成，记录实际时间。V-05 用单独的测量入口运行、独立计时，日常功能验证不重复采样。回执保留包摘要、授权/撤权、AV 计数、实际第二请求、续跑和原始测量样本。产品性能对照由 M3 收口。

## 7. 验收标准

- [x] AC-01 新点公开执行路径已签收，同一原生产物对两个真实受检、已安装的 ABC 包执行出不同结果，CLI 和第二次模型请求均可查。
- [x] AC-02 安装、参数和执行阶段各自的拒绝条件可分辨，权限和版本验证约束实际分派。
- [x] AC-03 受控超限、取消及重启产生确定结算。模型历史反映唯一结果。
- [x] AC-04 M1 闭环和初始资源测试可重放，明确可比对照、数值和缺失项。

## 8. 执行步骤

计划 worktree `D:/autostack/.wt/musk-111/auto-musk`，分支 `plan-111-dev`。开工时登记任务、派工、前置与 V 编号。Flash 为 DeepSeek Flash，先定型由负责人或资深工程师处理，独立复审使用不同于实施的上下文。

- [x] T-01 派工=Flash 先执行 §5 的隔离探针，先定型人签收声明准入、公开执行及预算/权限接口。可与 108–110 并行做探针。若当前清单或公开能力缺失，交上游最小复现和依赖，保留 T-02 等待（owner_stage: work，V-01、02）。
- [x] T-02 派工=Flash，前置 T-01 全链通过和 109。通过版本化接口接线包准入、代次、权限、工具注册与 A/B 测试包（owner_stage: work，V-01–03）。
- [x] T-03 派工=Flash，前置 110 和 T-02。执行完整端到端、进程恢复和第二次模型请求比较，保留原始证据（owner_stage: work，V-01–04）。
- [x] T-04 派工=Flash，前置 T-03。以独立测量入口记录五次单进程样本和可比对照口径（owner_stage: work，V-05）。
- [x] T-05 派工=独立复审，前置 T-04。优先复查宿主隔离、代次与撤权负控、真实 AV 执行、重启和测量可重放性（owner_stage: review，AC-01–04）。
- [x] T-06 派工=合入负责人，前置 T-05。验证模块 Spec 与冻结产物快进落地，汇总 M1 回执、依赖版本和后续候选项（owner_stage: merge，SD-01、02）。

## 9. 复审记录

- stage: new，PLAN-111 r1，outcome: pass，next: work after PLAN-109 and PLAN-110，T-01 的独立探针可提前。证据基于设计、DSH 固定基线与 APE 当前 API 走读。
- stage: new，PLAN-111 r2，outcome: pass，next: work T-01 独立探针。依据用户确认的开工审计修复范围、r1 锚定提交 `0914286`、APE 包声明清单与本次 §5–8。当前已知清单缺口的动态结果待留证。
- stage: work（T-01），PLAN-111 r3，outcome: blocked，next: 上游 auto-lang 切片；T-02–T-06 保持等待。worktree `D:/autostack/.wt/musk-111/auto-musk`，分支 `plan-111-dev`，基线 `854867b`，提交 `519fd6e`（探针）与 `9f2fad8`（日常套件）。探针 `harness/probes/ape-public/` 只依赖公开 API：`auto-ape 0.1.0`（feature `av`）与 `ace-av-core 0.1.0`，按路径指向 `D:/autostack/auto-lang/crates/`。未修改 auto-lang，未改动 108–110 的共享运行时，`harness/prepare.py` 未动。

**阻塞收据（§5 预期分支）**

- 上游身份：auto-lang `971b5bd9`（准备与验证时），会话结束为 `fe20b6f5`，两者之间 `crates/` 无差异且每次检查都干净；rustc/cargo 1.98.0；`cargo build --offline` 可用，已提交锁文件。
- 白名单原文在 `crates/auto-ape/src/pkg.rs:53-72`，第 74 行拒绝：`SYNTAX`、`OUTLINE`、`COMMAND`、`DIAGNOSTICS`、`ACTION`、`UI_PANEL`、`UI_STATUS`、`UI_SETTINGS`、`UI_EDITOR_TAB`、`LANG_INTELLIGENCE`、`LANG_LSP`、`PROCESS_TASK`、`DIFF_FILTER`、`DIFF_PROVIDER`、`SYNTAX_V2`、`FOLDING`、`DECORATION`、`TOOL_COMMAND` 各点，**不含 `harness.tool/v1`**。宿主侧 `ExtensionRegistry::register` 对该点成功，只有打包器拒绝。
- 探针 `verify` 退出 3，收据 `ape_public_path_blocked`，`failing_stage: new_point_admission`，原始诊断 `Compatibility("harness.tool/v1")`（显示为 `ape.compatibility: harness.tool/v1`），内嵌最小 manifest（`ape.plugin/v2`、host `musk-harness`、点 `harness.tool/v1`、包 `musk-probe-a`、贡献 `probe`、选择键 `.musk-probe-a`）。
- 四阶段里已成立的部分：真实生成通过（A/B 经公开 `compile_text_str_abc` 分别得到 `{"text":"M1-A"}` 与 `{"text":"M1-B"}`，各 5 步）；已支持的 `tool.command/v1` 对照通过（打包、安装、目录读取，重打包摘要与准备时相同）。安装/取回与真实执行两个阶段因准入被拒而没有运行，记为未验证。
- 摘要：源 A `ca865e23…`、B `55e040be…`（各 55 字节）；ABC A `3ddb7af6…`、B `ab89f0fe…`（各 267 字节）；对照包 `a69a8986…`（1 086 字节）；探针二进制 `1c9546ab…`（37 913 088 字节）。
- 按 §5 的规定：对照点与直接 AV 执行成功不关闭新点验收，也不作为 T-02 的开工凭证。下一步是上游把 `harness.tool/v1` 加入清单并提供有界公开执行入口；新版本在四阶段复跑通过之前，T-02 不派工。

**实测**：`cargo build --offline` 冷构建 74 s、增量 7.1 s。`tests/test_111_ape_public.py` 3 个用例，连续 4 次 3/3 OK，V-01 为 1.62 / 1.35 / 1.18 / 1.13 s，V-02 约 1.13 s，V-03 约 0.006 s（机器上始终有其他计划的 cargo 任务）。该套件不构建，只消费准备结果并拒绝陈旧的探针二进制。108–110 的套件未在本次改动上重跑：改动只新增 `harness/probes/` 与一个测试文件，且新 worktree 里没有准备好的 `musk-next.exe`。

**另记**：`TextStrCodeProvider` 为 `pub(crate)`，与 §4 的判断一致；真实执行阶段走公开的 `ace-av-core` 有界路径，宿主侧的准入检查由宿主承担。Cargo 的路径依赖不能取环境变量，`Cargo.toml` 固定指向 auto-lang 主检出，解析规则写在 README，运行时收据会重新记录上游提交与 `crates/` 的状态。
- stage: review（T-01 阶段复审），PLAN-111 r3，review_scope: phase，outcome: pass，next: 落地 T-01 切片，计划保持 blocked。reviewed_commit `9f2fad8`（复审提交 `3959632`，仅文档）。独立复审 agent 在分离上下文执行：在上游当前提交 `fe20b6f5` 上重读白名单、重新 `prepare` 与 `verify`，收据与 work 的逐字节相同（仅上游动态字段不同）；探针打的是真实的 `pack_apepkg`；把提交的源对着固定的路径重新编译，证明只用了公开 API；6 项摘要与 §9 一致；篡改载荷、`prepare.json` 与探针二进制的回放都被具名拒绝；套件 3 轮 3/3 OK（最慢 1.288 s）。见[阶段复审记录](../../../reviews/111-native-harness-ape-tools.md)。
- 随 pass 记录的非阻塞项：README 称收据的 stdout 与文件逐字节相同，实际差 `println!` 的一个尾换行；`Cargo.toml` 的注释钉着过期的上游提交号（运行时收据会重新记录真实提交）；套件的计时表在失败轮也打印 `OK`（仅外观）。
- stage: merge（T-01 切片），PLAN-111 r3，checkpoint: landed + cleaned（partial）。rebase 前后 `wt-guard` 均 clean；`git range-diff` 三个补丁逐条等价（`519fd6e→1607cb9`、`9f2fad8→2cb70a4`、`3959632→788bce6`）；`git merge --ff-only plan-111-dev` 快进落地到 `788bce6`。落地后在主检出复跑 `tests/test_111_ape_public.py` 3/3 OK。harness 构建链与基线逐字节相同。分支与 worktree 已清理；暂存区 `D:/autostack/plan-artifacts/plan-111` 作为具名持有保留（准备好的两份包、`prepare.json` 与 cargo 目标目录），因为日常套件只消费准备结果，上游新版本到来时也要在同一位置复跑四阶段；释放条件是 PLAN-111 交付。
- 上游缺口定性（隔离实验，未改任何仓库）：把 auto-lang `697edee1` 的整棵树导出到 `plan-artifacts/plan-111/what-if/` 的副本里，只在副本上改，探针的副本指向它。只加白名单还不够：`pack_apepkg` 过了声明校验，接着在 `crates/auto-ape/src/store.rs` 的 `admit_candidate_for_point`（约 1254 行，打包与 `sideload` 都会调用）被拒，原始诊断为 `Code("unsupported profile, host import or module state")`——未知的点落进了语法高亮提供方那条路径，要求 `main(input str) []int` 入口，`str → str` 的模块永远过不了。两处都是机械性缺口，改完后 `verify` 退出 0、四个阶段全部通过，不需要设计决定。
- 上游切片需要改的最小集合（副本上已验证）：`crates/auto-ape/src/host_sdk.rs` 增加常量 `HARNESS_TOOL_POINT = "harness.tool/v1"`；`pkg.rs` 白名单加入该常量；`store.rs` 的 `admit_candidate_for_point` 把该点并入 `COMMAND_POINT || TOOL_COMMAND_POINT` 那一支（`Payload::Source | Payload::Abc => Ok(())`）；`lib.rs` 的再导出加上该常量。应补的测试在 `crates/auto-ape/src/tests.rs`（该文件没有枚举白名单的用例，现有未知点拒绝用例不受影响）；文档涉及 `docs/specs/ace-migration/ape-host.md`。`CURRENT_HOST_API = (1,0,0)` 是否随新点递增留给上游判断。可选的更严格做法是用 crate 私有的 `TextStrCodeProvider::load` 校验 ABC，而不是直接放行。
- 副本上四阶段通过的证据：A 输出 `{"text":"M1-A"}`、B 输出 `{"text":"M1-B"}`（各 5 步）；撤销 A 后取回被拒（`ape.permission: plugin musk-probe-a is revoked`）而 B 不受影响；重开同一宿主仍能区分 A 与 B；非法载荷被拒（`abc.decode.checksum`），执行数 0；撤权后分派被挡，执行计数不变。
- 探针自身的一处错误（只在副本里修了，未入库）：安装代次是目录的修订计数，第二次全新安装得到 2 而不是 1。上游放行后重跑四阶段之前要先改探针这一处。
- 上游已立计划草稿：auto-lang [PLAN-1333](../../../../../auto-lang/docs/plans/archive/1333-ape-harness-tool-point.md)（`drafting`，L1）。按 auto-lang 的工作约定，L1 计划执行前须用户确认；确认并合入后，本计划在新 worktree 里先修探针的安装代次期望，再重跑四阶段，通过后派 T-02。
- stage: review（T-01 增量复审），PLAN-111 r3，review_scope: phase，outcome: pass。探针安装代次期望的修正 `76cd927`：读上游 `store.rs` 确认代次就是目录修订计数（`apply_with` 每条命令加 1），空 home 里两次安装依次为 1 和 2；写死 1 和 2 比相对关系更强，没有削弱任何检查。复审员自己重跑了通过分支（退出 0、四阶段全过）和阻塞分支（套件 3/3 OK，最慢 1.459 s）。
- stage: merge（T-01 修正），PLAN-111 r3，checkpoint: landed + cleaned（partial）。`76cd927` 与复审提交 `c9f2726` 快进落地，落地后套件 3/3 OK；worktree 与分支已清理。上游 auto-lang PLAN-1333 已由用户确认执行，正在实现；合入后在本计划重跑四阶段。
- 上游已交付：auto-lang PLAN-1333 于 2026-12-12 由用户确认后执行，独立终审 `pass`，快进合回 master（代码 `b5b5ae729d`，规范 `350840fa60`，复审 `c1444c0af6`，归档 `904477ff90`）。本计划消费的依赖版本是 auto-lang `c1444c0af6` 及之后的 master。它放行了 `harness.tool/v1`：常量、声明白名单、候选准入与再导出，共四处，外加测试与规范说明。
- T-01 重跑与后续任务在新 worktree `D:/autostack/.wt/musk-111/auto-musk`（分支 `plan-111-dev`，基线 `708e1f2`）里进行。
- 负责人对 T-02 的落点决定：harness 的二进制不用 Cargo，链接不了 auto-ape 的 crate，所以 APE 侧做成一个并排的旁路进程（Cargo 工程 `harness/ape-host/`，路径依赖与探针相同），由宿主壳在 profile 选中 APE 工具时启动，经运行目录里的请求/应答文件提供服务，与 PLAN-110 的日志服务同一套接法。安装、授权、步快照、分派准入时的权限与代次复查、有界执行都在旁路进程里；Auto 源承载 profile 选择、工具公布、结算链与已提交事实。这是本计划 §3 没有预见的平台接缝，与 109、110 的接缝同类。
- stage: work（T-01 重跑与 T-02–04），PLAN-111 r5，outcome: execution_done，next: review T-05。worktree `D:/autostack/.wt/musk-111/auto-musk`，分支 `plan-111-dev`，基线 `708e1f2`。提交：`cac8ca9`（探针套件在上游已放行时要求通过分支）、`15f05de`（旁路进程、准备阶段、profile 服务、Auto 侧接线）、`dc4dfba`（第二个停点与旁路进程的随宿主退出）、`3b62d5b`（验收套件与测量入口）、`11efa89`（规范与交叉引用）。未修改 auto-lang；auto `auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`、rustc/cargo 1.98.0。`musk-next.exe` sha256 `42c5706b…`（2 068 992 字节），`musk-ape-tools.exe` sha256 `161ff73f…`（37 816 320 字节），`musk-ape-public-probe.exe` sha256 `9547789f…`。

**T-01 重跑**

探针对着 auto-lang 主检出重建，`verify` 退出 0、`pass`：四个阶段与对照全部通过，执行数各 1，安装代次 1 与 2，收据绑定的上游提交是 `d76215c954`（`crates/` 干净）。日常套件 3 轮 3/3 OK，最慢 2.049 s；现在它用 `git merge-base --is-ancestor` 判断上游是否已含 `b5b5ae729d`，已含却退回阻塞分支时用例失败，判断不了祖先关系时也失败并说明原因。探针 README 里“当前上游预期阻塞”的说法已更正。

**实现落点**

- 旁路进程 `harness/ape-host/`（Cargo，路径依赖 `auto-ape`（feature `av`）与 `ace-av-core`），操作为 `open`、`install`、`authorize`、`revoke`、`select`（返回步快照）、`dispatch`（分派准入时重读权限与活动代次，再做有界执行）、`stats`。与宿主之间是运行目录里的 `ape/<op>.req` → `ape/<op>.ack`，请求的行结束符落盘后才被服务。
- `harness/prepare.py` 增加一步：离线构建旁路进程，把它的摘要和上游提交写进 provenance；测试因此拒绝陈旧的旁路二进制。
- profile 服务 `tools.ape`：设置 `package`、`contribution`、`selector`、`package_file`（可选）、`version`（可选的版本钉）、`signature`（必填）。Auto 侧 `harness/src/tools/ape.at` 是唯一与旁路进程交谈的模块；`agent/turn.at` 在步开始时取快照，分派时经旁路进程，结算链与 109、110 相同。

**计划文本之外的落点（均写进了规范）**

- 预算耗尽没有用“会循环的受控插件”：上游的文本入口只接受单返回体的源。预算耗尽是在真实准入、真实执行的字节上，用宿主一侧的 `MUSK_TEST_APE_FUEL` 覆盖观察到的。
- 错误码分两类：`ape_*` 是安装与基础设施错误，终止 turn；`tool_*` 是工具层错误，作为该调用唯一的结果内容 `{"code":…}` 结算，turn 继续。快照时未授权是 `tool_not_authorized`；快照时已授权、分派准入时被撤是 `tool_revoked`。
- `tool_provider_conflict` 是配置拒绝（退出 2），比计划写的“步启动前报告”更严：0 个请求、0 次执行。
- 签名策略只有 `none` 被准入。上游的 `sideload` 不校验签名；完整性靠包的摘要链与 ABC 的所有者校验。版本钉是唯一可观察的“错版”拒绝，因为版本不符的包在上游照样能打包和安装。
- 停点握手在驱动一侧：`before-ape-dispatch` 之外另加了 `after-ape-commit`。
- 64 KiB 结果上限在旁路进程里按字节判定：Auto 运行时对文件读取有 65 536 字节的上限，超限输出不越过接缝。
- “旧冻结包不能被另一个执行实例代替”落成三条：不做结果缓存（重复的 call ID 会再执行一次）；续跑时不重跑已结算的调用；准入时重查代次与摘要。

**实测**（机器上始终有其他计划的 cargo 任务；完整准备 42–115 s）

| 范围 | 结果 | 执行 |
|---|---|---|
| `tests/test_111_ape_tools.py`，连续 3 次 | 16/16 OK ×3 | 最慢用例 1.612 s |
| `tests/test_111_ape_public.py`，连续 3 次 | 3/3 OK ×3 | 最慢 2.049 s |
| `tests/test_108_native_harness.py` | 18/18 OK | 约 1.9 s |
| `tests/test_109_agent_loop.py` | 21/21 OK | 约 20 s |
| `tests/test_110_session_store.py` | 14/14 OK | 约 7 s |

V-05 的五个样本（单独的测量入口 `tests/measure_111_closure.py`，150 个已结算的无工具轮次、1050 条历史事件、163 917 字节的日志，新进程与新运行目录）：首个事件 0.90–1.29 s，整轮 6.3–21.1 s（较空的一轮是 6.6–9.8 s），进程树峰值工作集 13.9–14.3 MB，`inspect` 恢复 0.767 s。可比的 DSH 记录是另一种工作负载，Pi 没有可复用的基准，缺失项在测量入口的输出里列明。两轮的原始样本保留在 `plan-artifacts/plan-111/measure-111/`。

**随 execution_done 交复审的项**

- 预算耗尽的做法与 V-03“受控插件耗尽预算”的字面不同。
- 重复 call ID 的语义（再执行一次）是否符合 V-03 的原意。
- 上游 master 在实现期间前进了多次：旁路进程绑定 `dd91f308`，探针收据记录 `d76215c954`；两者都在运行时重新记录上游身份。
- stage: review（终审，T-05），PLAN-111 r5，review_scope: final，outcome: pass，next: merge T-06。reviewed_commit `11efa89`（复审提交 `26a79ef`，仅文档）。独立终审 agent 在分离上下文执行：`test_111_ape_tools` 16/16 OK ×3（最慢 1.194 s）、`test_111_ape_public` 3/3、`test_110` 14/14、`test_109` 21/21、`test_108` 18/18；自己跑了一次测量入口（42.75 s，5 个真实样本）并把保存的一轮样本与原始文件逐项核对；12 组、54 项自设反例全部符合契约，包括：不是 `str -> str` 的 ABC 被不透明地安装、分派时以 `tool_bad_payload` 结算且执行数 0；不用停点、靠 2 s 的模型延迟让撤销先于分派准入，得到 `tool_revoked`；旁路进程被杀后 turn 以 `ape_unavailable` 失败且不重启；宿主被杀时旁路进程随 Job Object 回收；陈旧或畸形的 `ape/*.req` 不会卡住服务。8 个计划外落点全部裁定为可接受的本地落点，没有未经批准的契约变更。见[终审记录](../../../reviews/111-native-harness-ape-tools.md)。
- 随 pass 记录的非阻塞项：分派准入表缺一条可观察路径——快照之后篡改已安装的字节，分派以 `ape_integrity` 结算（上游先做完整性校验），而不是表里的 `tool_generation_changed`；行为上是安全的（执行数 0）；`install` 对已存在的同一包 ID 不比对磁盘上的包文件与已安装字节；`bad_tool_config`（退出 2）没有入库的用例，复审员自己验证过。
- stage: merge（T-06），PLAN-111 r6，checkpoint: landed + canonical_verified + archived。rebase 前后 `wt-guard` 均 clean；`git range-diff` 六个补丁逐条等价（`cac8ca9→08fbe45`、`15f05de→1dcba43`、`dc4dfba→1cc5230`、`3b62d5b→1e773c9`、`11efa89→accd550`、`26a79ef→9297823`）；`git merge --ff-only plan-111-dev` 快进落地到 `9297823`。落地后的 `harness/` 与 `tests/` 同通过复审的提交逐字节相同，落地树上复跑五套：`test_111_ape_tools` 16/16 OK、`test_111_ape_public` 3/3 OK、`test_110` 14/14 OK、`test_109` 21/21 OK、`test_108` 18/18 OK（机器有负载，`test_111_ape_tools` 整套 14.6 s，逐例门限以复审的空窗测量为准）。规范 `harness-ape-tools.md` 及交叉引用即冻结的文档增量。
- M1 回执：实际 ABI 为 APE 包声明 `ape.plugin/v2`、扩展点 `harness.tool/v1`、载荷 ABC、入口 `main(input str) str`；执行能力为公开的有界路径，预算 250000 步、32 层调用帧、1 MiB slot、250 ms；依赖版本 auto-lang `dd91f308`（自放行提交 `b5b5ae729d` 起 `crates/` 逐字节未变）。测量样本见[交付报告](../../../reports/111-native-harness-ape-tools.md)。后续候选：签名策略、真实供应商模型、Linux 分支、单行 1 MiB 与日志总量的上限。
- stage: merge，PLAN-111 r6，checkpoint: cleaned（delivered）。`plan-111-dev` 已确认为主分支祖先后删除；worktree 移除前 `wt-guard` clean，树内只剩测试运行留下的 Python 缓存；组目录已空并删除；暂存区 `D:/autostack/plan-artifacts/plan-111` 在测量样本与各项收据折叠进本文件和交付报告后整目录删除，具名持有 `PLAN-111-APE-PUBLIC-PATH` 随之释放，登记表已更新。日常运行前要先跑 `python harness/prepare.py`（它会重建旁路进程与测试包），探针按其 README 单独准备。

## 10. 待澄清事项

T-01 定型人确认上游采用受支持的新点准入与有界公开执行链。当前 APE 清单缺口要以最小 manifest 的实际拒绝留证。若需变更 auto-lang，由独立上游切片处理，待新版本在 §5 四阶段复跑通过后才能派 T-02。M1 的验收要求真实 APE 执行路径和实际第二次模型请求。
