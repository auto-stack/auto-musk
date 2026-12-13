---
plan_id: PLAN-108
status: archived
completion_kind: delivered
cleanup_state: cleaned
feature_name: 原生 Harness 启动、profile 与服务生命周期
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-11T01:30:00+08:00
plan_revision: 2
current_step: 5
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

[设计 §1–3](../../../designs/014-native-harness.md) · [M1 路线](../../../roadmaps/native-harness.md#m1--windows-原生-headless-闭环) · [DSH 组装源码](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/boot/app-boot/src/profile.ts)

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

- [x] AC-01 Windows 上得到源自 Auto 的独立原生产物，仓外可以运行。回执包含精确命令、依赖、源文件和二进制证据。
- [x] AC-02 profile 解析和诊断覆盖成功与拒绝条件，确定性来自实际有效配置输出。
- [x] AC-03 启动失败和关闭路径的资源顺序由真实实例事件验证。
- [x] AC-04 新旧安装和数据可并存，最小 CLI 启动无外部运行时、无监听服务。

## 8. 执行步骤

计划 worktree `D:/autostack/.wt/musk-108/auto-musk`，分支 `plan-108-dev`。开工时把每个任务的派工、前置、V 编号和证据位置登记到可用的任务跟踪器。Flash 指可交给 DeepSeek Flash，先定型指项目负责人或资深工程师确认接口和判据，独立复审使用不同于实施的复审上下文。

- [x] T-01 派工=Flash 可直接执行探针，先定型人签收桥接。按 §5 跑 42/44、参数/返回与错误正反例，交原生构建入口和命令回执。须新增上游行为时交最小复现（owner_stage: work，V-01）。
- [x] T-02 派工=Flash，前置 T-01 的桥接回执。建立 `harness/` 包和独立配置根，实现 §5 命令、profile 校验及脱敏输出（owner_stage: work，V-01、02）。
- [x] T-03 派工=Flash，前置 T-02。实现共享 host 启动/释放和 `start --once`，以同一二进制验证三条时序（owner_stage: work，V-03）。
- [x] T-04 派工=Flash，前置 T-03。提交独立准备与验收入口，记录隔离证据、逐例时间及产物 SHA-256（owner_stage: work，V-01–04）。
- [x] T-05 派工=独立复审，前置 T-04。用固定提交重跑构建来源正反例、启动时序和旧根隔离，核对现行规范差异（owner_stage: review，AC-01–04）。

## 9. 复审记录

- stage: new，PLAN-108 r1，outcome: pass，next: work。依据设计 §1–3、M1 和上述 DSH 冻结提交。当前记录只证明计划可开工。
- stage: new，PLAN-108 r2，outcome: pass，next: work T-01。依据用户确认的开工审计修复范围、r1 锚定提交 `0914286` 与本次 §5–8。先签收构建与宿主桥接回执，再交下游任务。
- stage: work，PLAN-108 r2，outcome: in_progress，next: T-02；status=executing，current_step=1/5。工作树 `D:/autostack/.wt/musk-108/auto-musk`（分支 `plan-108-dev`，基线 `ff1c8a4`，新建后 `wt-guard.ps1` clean、tracked 链接 0）。本会话接管，无其他 Relay/agent 持有。
- T-01 多模块 A2R（V-01 前半）实测：`AUTO_ACE_RUST=ace`、`AUTO_ACE_RUST_PROOF=<scratch>/proof.json`、移除 `AUTO_ACE_CANDIDATE`/`AUTO_ACE_SCRIPT_SYS`，`auto rust main.at`（`use util.twice` + `pub fn twice`）退出 0，stdout `[a2r] project form: 2 modules -> rust/src (entry `main`)`；proof `{"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`；`rustc --edition 2021 rust/src/main.rs -o native-probe.exe` 退出 0，复制到与源码无关目录执行输出 `value:42`、退出 0。负控把 `twice(21)` 改为 `twice(22)` 后重生成并重链接，输出 `value:44`，旧产物无法蒙混。生成三件套 `main.rs/generated.rs/a2x_runtime.rs`，exe sha256：42 版 `a937be5117eb58c5a8773d46da93990eb3aa5a16e423ac8997ab48af6f43dd60`，44 版 `7ffe16ca80a56c4d763f3bb4592503d964e5f8f16783a2ff3528c57768ff1d28`。
- T-01 构建身份：Auto 二进制 `D:/autostack/auto-man/target/debug/auto.exe`，`auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`，sha256 `ce22a3463e6c1548b47bcd7d37b8c03cfc232857c66f4e3c330478d1f35dcb37`；`auto` crate 默认特性含 `ace-candidate`（`crates/auto/Cargo.toml`），A2R 派发证明该腿实际链接。`rustc 1.98.0 (88d9e12ae 2026-08-18)`，链接命令即上面单条 `rustc`，无 Cargo/外部 crate。
- T-01 宿主桥接探针（同一构建链）：Auto 侧 `fn main() int` 读 `std.process.args()`/`std.conv.to_int`，经 `support.render` 用 `std.json.json_str/json_int` 输出结构化 JSON；Rust 宿主壳只做 `generated::fn_main()` → 退出码映射（trap 走 stderr JSON、退出 70）。`probe.exe 你好 21` → `{"text":"你好","value":42}`、退出 0；缺参 → `{"code":"bad_args"}`、退出 2；`hi xyz` → `bad_args`、退出 2。证明 argv（含 Unicode）与数值经宿主平台接口到达 Auto，结构化结果可回传。探针源码/产物在 `D:/autostack/plan-artifacts/plan-108/probe/`。
- T-01 结论：现有 `auto rust` 多模块 A2R 与 Auto 系统库（`std.process`/`std.file`/`std.env`/`std.json`/`std.bytes`/`std.conv`）足以承载本计划，无需上游变更；生产形态采用“生成平台运行时 + 极薄 Rust 退出码宿主壳”，profile 规则与生命周期留在 Auto 源。注意 `reply` 是 Auto 保留字（首轮探针命名冲突导致 `source.syntax`，改名后通过）。

- stage: work，PLAN-108 r2，outcome: execution_done，next: review T-05；status=execution_done，current_step=4/5（T-05 复审待执行）。实现提交 `a1e63a9`（`plan-108-dev`，基线 `ff1c8a4`，树干净，入库源为 LF）。依赖：Auto `auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`（sha256 `ce22a346…dcb37`，`ace-candidate`）、`rustc 1.98.0`；未改任何依赖仓。
- T-02/T-03 实现：`harness/pac.at`、`harness/src/main.at`（argv→分层→准入→命令）、`src/profile/{model,text,parse,effective,validate,json,builtin}.at`（Atom 子集扫描器、整条覆盖、同层重复、缺依赖/环/依赖序、脱敏 JSON、发行内置 A→B→C）、`src/host/fixture.at`（`test.service`、事件日志、资源计数、逆序释放）、`harness/host/main.rs`（仅把 Auto 入口整数映射为退出码，trap 退出 70）。新增诊断码（计划五码之外，已写入规范）：`bad_args`、`profile_not_found`、`overlay_not_found`、`fixture_resource_leak`（退出 3）。
- T-04 准备入口：`python harness/prepare.py`（`auto rust src/main.at` 工程形态 9 模块 → 校验 proof `engine=a2r,a2r_dispatches=1,legacy_dispatches=0` → `rustc --edition 2021 -A warnings host/main.rs -o build/musk-next.exe` → 另建 42/44 双模块探针并从无关目录冷链接执行 → 写 `build/provenance.json`：工具版本、Auto/源/生成物/二进制 sha256、命令与原始输出）。实测 55.5s（其中生成约 45s、链接约 30s 量级，均为构建阶段，不计入用例）。`harness/rust/`、`harness/build/` 已加入 `.gitignore`。
- T-04 产物身份（最终，源已归一为 LF）：`musk-next.exe` 808448 字节，sha256 `864ecf7338be72ca17ef6cd790162891b779bfe1108238cc274013c7610b81ee`；探针 42/44 可执行文件哈希不同且分别输出 `value:42`/`value:44`（完整值在 provenance）。
- T-04 验收入口：`python tests/test_108_native_harness.py`（仅消费 provenance 绑定的产物，缺失或陈旧即具名 preparation failure；用例内不生成、不编译）。本会话实测 `Ran 13 tests … OK`，总墙钟 3.945s，逐例（含 setup/cleanup）：v01_help 0.013、v01_probes 0.025、v01_standalone 0.323、v02_overlay 0.039、v02_no_overlay 0.024、v02_secret_masked 0.024、v02_refusals(6 子例) 0.088、v02_missing/bad_args 0.038、v03_success 0.022、v03_fail_b 0.027、v03_invalid_graph 0.037、v03_no_residual 0.309、v04_old_roots 3.256（对 `~/.config/autoos` 前后全量哈希快照，历次 2.4–5.1s）。13 例均 ≤10s。
- 判据灵敏度：把 `host/fixture.at` 的逆序释放突变为正序后重走 prepare，套件退出码 1（红）；恢复后 13/13 绿。首轮开发中的真实失败同样被套件捕获：尾逗号列表解析缺陷、argv 循环尾部 return 触发 `verify.block-structure`。
- 语言约束记录（供 109+ 复用）：条件循环写 `while cond`（Auto 语言面 `for` 仅 `for x in list`）；`reply`/`tag`/`spec` 为保留字；`List.push/set` 需 `.move` 或全新值，`List.clone()` 不可用（记录 `.clone()` 可）；列表元素视图不能绑定到局部再取字段，须 `.clone()` 或内联投影；调用实参和形参表须单行带逗号。
- 待复审门：T-05（owner_stage=review）独立复审 AC-01–04、重放构建来源正反例与旧根隔离；merge 门：rebase 后 wt-guard、ff-only、路线 M1 状态行与归档链接、报告、worktree 与 scratch 清理。Design §3 的实际构建入口说明已随实现提交（文档变更，待复审冻结）。

- stage: review，PLAN-108 r2，outcome: needs_fix，next: work 修复轮（T-05 复审 `0a3a2ad`）。reviewed_commit `a1e63a9`（树干净，实现零改动）。AC-01/03/04 复审实测成立；AC-02 五码/覆盖/脱敏成立，但发现 S2 缺陷 F-1（前导零裸整数 `port: 007` 致 stdout 非有效 JSON，违反冻结规范承诺）及 S3 规范精度项 F-2（输出序≠激活序的表述）、F-3（stderr 诊断未脱敏）、F-4（未知转义/重复键/原始控制字符静默接受）、F-5（短秘密子串脱敏破坏标识符）与 S4 备注 F-6。额外诊断码与退出码 3/70 被判定为可接受的本地补全。证据与逐例计时见 [docs/reviews/108-native-harness-host.md](../../../reviews/108-native-harness-host.md)。status=executing，current_step=4/5。
- stage: work，PLAN-108 r2 修复轮 1/3，outcome: execution_done，next: review 复验。修复提交 `2b24dff`（在复审提交 `0a3a2ad` 之上）。闭合：F-1/F-4 在 `profile/parse.at` 拒绝（前导零与 `-0` 数字记号、非 `\"`/`\`/`
`/`	`/`
` 转义、字符串内原始控制字符、同对象重复键含顶层）；F-3/F-5 改为整值相等脱敏，覆盖设置值与 stderr 诊断的 `id`/`field`/`missing`/`cycle`；F-2 修正规范表述（输出序=组合位置序，激活序=依赖序）；F-6 删除无用的 `restricted`、证据计时恒写、子命令之后的全局选项按 `bad_args` 拒绝。新增 4 个用例（畸形文档 7 子例、短秘密不破坏标识符、诊断脱敏、选项顺序）。
- 修复轮计时（机器空闲，无 rustc/cargo/auto/nextest 时重跑）：`prepare.py` 50.2s（构建阶段），`musk-next.exe` sha256 `e1a790fe22537fd98c20f288a24be22134cf666b58fbc6c5d6aad4556685c3c9`（随后只改了测试文件，产物未变）；套件 `Ran 17 tests` OK，三次总墙钟 1.158/1.218/1.151s，单例最大 0.35/0.407/0.307s。保留的慢跑记录：负载下的两次尝试 `v04_old_roots` 分别 39.135s 与 21.482s（逐个打开并哈希 2091 个文件，受磁盘/杀毒扫描影响），超过 10s 门限；该用例已改为不打开文件的目录项元数据摘要（路径、大小、修改时间）后达标，前两次不计为通过证据。

- stage: review，PLAN-108 r2（修复轮 1 复审），outcome: needs_fix，next: work 修复 R2-F-A；reviewed_commit `2b24dff`（复审提交 `db6621f`）。F-1/F-3/F-5/F-6 与 F-2 规范订正经复验收口（prepare 50.3s，17/17 三轮 1.301/1.210/1.130s，最大单例 0.467s；v04 元数据快照判定充分，边界为对“同大小同修改时间的对抗性改写”不敏感）。遗留 S2：修复轮 1 的 `reset_keys` 在解析嵌套对象时清空外层键表，被嵌套对象隔开的重复键（顶层 `schema`、服务 `id`）静默接受；另 S3 裸 `-0`、S4 子命令后的 `--help`、S4 整数设置值不参与脱敏三项规范精度。证据见 [复审终审第 2 轮](../../../reviews/108-native-harness-host.md)。
- stage: work，PLAN-108 r2 修复轮 2/3，outcome: execution_done，next: review 复验。修复提交 `880ddf1`。R2-F-A 改为每对象独立键作用域（`push_scope`/`pop_scope`，不再丢弃外层键），新增“嵌套对象之后的重复键”两个用例；R2-F-B 裸 `-0` 按 `bad_schema` 拒绝；R2-F-C/C 按实际行为订正规范（任何位置的 `--help` 打印用法并退出 0；脱敏针对字符串设置值）。空闲机器取证：`prepare.py` 65.0s，`musk-next.exe` sha256 `8975b2f9c278f3f03171ade9c5517d616bb9e87eb9b1be98a136e956ab16b2a1`（821248 字节）；套件 17/17 OK，总墙钟约 2.1s，单例最大 0.759s。

- stage: review，PLAN-108 r2（修复轮 2 复审），outcome: needs_fix，next: work 修复 R3-F-A；reviewed_commit `880ddf1`（复审提交 `f94f320`，树干净）。R2-F-A 两例与 R2-F-B 收口；R2-F-C/D 以规范对齐收口（复审判定可接受、无需改码）；更深的嵌套与跨层重复经复验正确。新发现 S2 回归 R3-F-A：`pop_scope` 只弹标记不裁剪键表，外层重复检查命中残留的内层键，三类合法文档被误拒 `bad_schema`（顶层 `schema` 在含同名 settings 键的 `services` 之后；服务 `requires`/`id` 在含同名键的 `settings` 之后）。复验实测 prepare 72.2s，17/17 三轮 1.775/1.509/1.464s，最大单例 0.596s。详见 [复审终审第 3 轮](../../../reviews/108-native-harness-host.md)。
- 连续两次最终复审失败后的诊断（修复轮 3 前）：

| 遗留不变量 | 先前检查为何漏掉 | 受影响路径 | 判据/设计调整 | 当前结果 |
|---|---|---|---|---|
| 重复键只在该对象内判定：既不漏拒，也不误拒 | 第 1 轮只加了“重复键应被拒”的反例，没有同时加“同名列出现在不同嵌套层级必须被接受”的合法对照；作用域用共享键表实现，漏拒与误拒是同一处状态的两个方向，只测一个方向看不见另一个 | `profile/parse.at` 的 `unique_key`/`push_scope`/`pop_scope`，文档、服务、settings 三级对象 | 作用域退出时把键表裁回标记；验收新增 `test_v02_same_key_name_at_different_nesting_levels_is_valid`（四个合法对照：`services` 之后的顶层 `schema`、`settings` 之后的服务 `requires`、`settings` 之后的服务 `id`、两个服务重复同名字段） | 修复前二进制（`880ddf1`）上新对照 FAIL（红），修复后 18/18 |

- stage: work，PLAN-108 r2 修复轮 3/3，outcome: execution_done，next: review 复验。修复提交 `60d1deb`。
  证据现状：仅有负载机器上的开发构建（`prepare.py` 42.6s，`musk-next.exe` sha256 `e02dcfa76335fdb0a1b13e1e6f5b5375375596bb47df34afe142bafb37313953`，18/18 OK，1.826s）。**本提交尚无空闲机器取证**：其他 agent 的 rustc/cargo/nextest 持续占用，work 侧等待空闲 30 分钟后放弃，已停止后台等待以免与复审构建冲突；空闲计时报取以复审方第 4 轮的自跑为准。

- stage: review，PLAN-108 r2（修复轮 3 复审），outcome: pass，next: merge；reviewed_commit `60d1deb`（复审提交 `4103b0a`，树干净，实现零改动）。按 §9 诊断双向复验：`pop_scope` 裁剪后，合法对照 10 例（含 R3-F-A 三例、三级同名链、新套件对照 4 文档）与拒绝对照 9 例（R2-F-A 两例、嵌套对象前后重复、跨服务/overlay 重复、`-0`）同时成立；成功/失败时序、五码、脱敏、陈旧负控（18/18 具名失败）、旧根隔离（聚合哈希不变）全部复验，无新发现、无回归。占用如实记录：他人 cargo/rustc 持续 3–12 进程，复审以负载窗口计时为准——prepare 90.565s（构建阶段），套件 18/18 ×3 = 1.476/3.960/3.514s，最大单例 0.531s（重载峰值 1.123s），均 ≤10s 门。冻结契约 = `docs/specs/modules/harness-host.md`（`880ddf1` 定稿）与设计 §3 构建入口段。详见 [终审记录](../../../reviews/108-native-harness-host.md)（共 4 轮：3 次 needs_fix、1 次 pass；修复轮 3/3）。status=reviewed，current_step=5/5。
- 已知边界（复审记录，非阻断）：trap → 退出 70 仅静态核对；v04 旧根快照为元数据摘要，对“同大小同修改时间的对抗性改写”不敏感；rustc 链接产物不可逐字节复现（生成 Rust 源一致，provenance 逐次绑定）；本阶段发行内置即 A→B→C fixture 链，唯一提供者 `test.service`。
- merge 门：M1 路线状态行与归档链接、交付报告、wt-guard/ff-only、worktree 与 scratch 清理。

- stage: merge，PLAN-108 r2，checkpoint: landed + archived。实现与文档经 rebase（无变化，`60d1deb` 仍为 reviewed_commit）后 `wt-guard` clean，`git merge --ff-only plan-108-dev` 快进落地于 `60935d5`（含交付提交 `a1e63a9`、修复 `2b24dff`/`880ddf1`/`60d1deb`、复审 `0a3a2ad`/`db6621f`/`f94f320`/`4103b0a`、报告与路线状态 `60935d5`）。落地前在 worktree 重跑套件 18/18 OK（负载机器，8.162s）。规范 `docs/specs/modules/harness-host.md` 与设计 §3 构建入口段随实现落地，报告见 [交付报告](../../../reports/108-native-harness-host.md)。

- stage: merge，PLAN-108 r2，checkpoint: cleaned（delivered）。`plan-108-dev` 已确认为主干祖先后删除；worktree `D:/autostack/.wt/musk-108/auto-musk` 移除前 `wt-guard` clean，组目录已空并删除；暂存区 `D:/autostack/plan-artifacts/plan-108/`（探针、冒烟、证据、复审探针，31MB）移除前 `wt-guard` clean，已整目录删除并在保留登记表登记为 `deleted-at-merge`，无未解决问题持有。main 上仅保留原有无关未跟踪项（`.agents/`、`1`、`tests/__pycache__/`），未触碰。

## 10. 待澄清事项

T-01 的执行人先跑已证实的多模块入口。结构数据、参数或错误经桥传递不成立时，定型人依据最小复现确认可支持的宿主方案或产生上游依赖。T-02 及 109 以签收的 V-01 回执为前置。
