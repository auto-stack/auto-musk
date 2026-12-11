# PLAN-111 阶段复审 · T-01 公开执行探针（具名阻塞）

- Plan：[111-native-harness-ape-tools](../plans/111-native-harness-ape-tools.md)，`plan_revision: 3`，`status: blocked`（§5 T-01 为契约，§9 载 work 回执；T-02–T-06 保持等待）
- review_scope：**phase**（绑定被审提交；本切片落库**不等于交付本 Plan**——M1 验收仍要求真实 APE 执行路径与第二次模型请求，AC-01–04 全部未勾）
- 复审人：独立 phase 复审 agent（ZCode CLI 独立上下文，非实现会话；实现会话的内部检查不能替代本复审）。限制：只读实现与规范，唯一写入是本文档及其文档提交；不修改实现/测试/Plan；上游 `D:/autostack/auto-lang` 严格只读（他人未提交改动在场）；任何位置不制造 junction/symlink（全程 ReparsePoint 扫描为零）；不 push、不 merge、不 rebase；scratch 仅在 `D:/autostack/plan-artifacts/plan-111/review/`，可复现输入均内联于本文。
- worktree：`D:/autostack/.wt/musk-111/auto-musk`，分支 `plan-111-dev`，基线 `854867b`，**reviewed_commit `9f2fad855f5294d0c82dfc9ba7873db3a60873e4`**（`519fd6e` 探针 + `9f2fad8` 日常套件，恰 2 个提交）。`git diff 854867b..HEAD` 恰 5 个文件、3197 行插入、0 行删除：`harness/probes/ape-public/{Cargo.toml 24, Cargo.lock 1581, README.md 77, src/main.rs 1205}` + `tests/test_111_ape_public.py`（310）。复审全程树净（连 `tests/__pycache__/` 都不存在）；`harness/prepare.py`、`harness/host/`、既有测试与基线逐字节相同（diff 为空）。
- 语义基线：Plan r3 §5 T-01 表格与「verify 只在四阶段……退出 0；当前源码的预期分支为 `ape_public_path_blocked`、退出 3」条款；§9 work 回执。
- 依赖身份（本会话实测）：上游 auto-lang 主检出 HEAD `fe20b6f5b900cd6a3a20408c505870cf6b78bfdd`（2026-12-11 09:27 +0800，docs(PLAN-1327)）；work 准备/验证时为 `971b5bd9bf37…`（09:22）；`Cargo.toml` 注释载 `8d5165e00d…`（08:50）——**三者之间 `git diff -- crates/` 均为空**，`crates/` 在每次检查（含复审全程）都干净；crate 版本 auto-ape 0.1.0、ace-av-core 0.1.0（与上游 Cargo.toml 实测一致，与收据一致）。cargo/rustc 1.98.0（797e8a9bc / 88d9e12ae）。探针二进制（work 构建）sha256 `1c9546abe2b30dbb53e856182aaa3d60e1ea394ee1e08a3cf3f0f14fa84cf402`、37 913 088 字节——与 `packages/prepare.json` 绑定值及 Plan §9 相符；复审自构建二进制 sha256 `18d94b1024e78f1a…`（见发现表 F-2 关于注释提交号）。Python 3.14。

## 结论

**pass**（phase，reviewed_commit `9f2fad8`）。T-01 的具名阻塞以本会话亲手执行完整成立：在当前上游 HEAD `fe20b6f5` 上亲手重跑 `prepare`（0.720 s）与 `verify`（退出 3），收据与 work 回执在排除动态上游字段后**逐字段相同**（`ape_public_path_blocked` / `new_point_admission` / `Compatibility("harness.tool/v1")`）；白名单在 `crates/auto-ape/src/pkg.rs:53-72` 亲手读过，`harness.tool/v1` 确不在列，第 74 行拒绝，`pack_apepkg`（`store.rs:1650`）确实先经 `declaration.verify()` 走该白名单——探针打的是**真实打包器**而非仅 `verify_decl`，且 `tool.command/v1` 对照以四次独立打包同一摘要、安装、目录读取证明包 API 可用，从未被用来冒充新点准入。四份独立 prepare 的控制包摘要全部为 `a69a8986…`（确定性成立）；全部六项产物摘要与 Plan §9 相符；五项篡改反例（载荷翻转、prepare.json 两处、真实陈旧二进制、伪造收据）全部被具名拒绝。日常套件 3 轮 3/3，最慢例 **1.288 s**，无构建路径，新鲜检出场景给named preparation failure。发现 **0 个阻塞项**，4 项 S4 非阻塞（见发现表）。诚实性核对通过：§9 如实记录两阶段未验证、`TextStrCodeProvider` 为 `pub(crate)`（`av.rs:206` 实测属实）、README 明写 exit 3 语义与探针不能证明什么。

## T-01 判据 → 证据对照

除注明外均为本会话亲手执行（本轮，上游 `fe20b6f5`）。

| §5 T-01 判据 | 实测证据（断言实质，非仅名字） | 结果 |
|---|---|---|
| 三行准备命令可行，签收确切依赖提交、feature、命令、产物哈希 | `cargo build --offline --manifest-path harness/probes/ape-public/Cargo.toml --target-dir <scratch>/target` 复审对**提交源**冷构建成功（dev profile，91 s 含 13 个他方进程竞争；work 冷构建 74 s，同量级）——编译成功本身即 rustc 对「只用公开 API」的强制证明；`prepare` 0.720 s 产出 `prepare.json`（绑定二进制 sha、上游 commit+`crates/` dirty、源/ABC/manifest/control 包哈希） | ✅ |
| 真实生成：`compile_text_str_abc` 分别编译 A/B，不同源不同字节；公开入口验证并执行 | 收据 `real_generation`：A `{"text":"M1-A"}`（5 步）、B `{"text":"M1-B"}`（5 步）；ABC sha `3ddb7af6…` ≠ `ab89f0fe…`（各 267 字节）；探针走公开 `decode_abc_limited` + 宿主侧准入检查（closures profile、无宿主/来宾导入、无全局/初始化、`d_main(input str) str`）+ `verify_abc`（owner `auto.mir.av-closures/1`/`packages`）+ `execute_entry_text`（250 000 步/32 帧/1 MiB/250 ms 全部生效） | ✅ |
| 新点准入：`ape.plugin/v2`、host `musk-harness`、point `harness.tool/v1`、`payload=abc`，经 `ExtensionRegistry::register` 与 `pack_apepkg` | `register_ok: true`（上游 `lib.rs:633` 接受任意 `<ns>/v<数字>` 点——宿主侧不设卡，卡在打包器）；`pack_a`/`pack_b` 均 `Compatibility("harness.tool/v1")`（prepare 与 verify 各试一次，共四次独立尝试，诊断逐字段相同）；白名单 `pkg.rs:53-72` 亲手读，18 个点全枚举，无 `harness.tool/v1`；`grep -rn harness.tool` 上游两 crate **零命中**；收据内嵌最小 manifest（包 `musk-probe-a`、贡献 `probe`、选择键 `.musk-probe-a`） | ✅（预期拒绝） |
| `tool.command/v1` 对照：只证明现有包 API 可用 | 对照包四次独立 `pack_apepkg` 摘要全部 `a69a898656a2…`（1 086 字节）——确定性；`ApeHostSdk::open`+`sideload`+`select_contribution`+`read_contribution_payload` 全通过，包/贡献/点/digest/载荷逐项核对；README 与收据 note 均明写「只证明包 API，永不关闭新点验收」 | ✅ |
| 预期分支：`ape_public_path_blocked`、退出 3、输出失败阶段和可复现输入 | 本会话 `verify` 退出 3，`outcome: ape_public_path_blocked`、`failing_stage: new_point_admission`、`diagnostic_debug: Compatibility("harness.tool/v1")`、`diagnostic_display: ape.compatibility: harness.tool/v1`、最小 manifest 内嵌；与 work 在 `971b5bd9` 的回执排除动态字段后逐字段相同；work 构建与复审构建两个二进制的收据亦逐字段相同（行为由源决定，不由二进制决定） | ✅ |
| 未获支持的两阶段不得虚报 | `install_retrieve`、`real_execution` 在收据中为 `null`；套件 V-01 在 blocked 分支显式 `assertIsNone` 两阶段（`test_111_ape_public.py:208-209`）；§9 明写「记为未验证」 | ✅ |
| 不修改 auto-lang / 108–110 共享运行时 / `harness/prepare.py` | diff 仅 5 个新增文件；上游 `crates/` 全程干净；构建/验证全部写入 scratch（复审构建后复查上游 `target/` mtime 早于本会话，无探针产物）；`prepare.py` diff 为空 | ✅ |
| 测试设计（§6 V-01/V-02 的探针部分）：无构建、≤10 s、拒绝陈旧准备 | 见下方计时表；测试唯一子进程是prepared exe（`timeout=9`），`PREPARE_COMMAND` 只是错误消息里的字符串——无可达构建路径；缺失/陈旧准备给named failure + 精确重建命令 | ✅ |

## 本会话实测命令与计时（占用如实记录）

机器占用：全程有他方计划的 cargo/rustc/link 进程（每轮实测 13 个），与 work 回执运行条件同类（§9 同样注明「机器上始终有其他计划的 cargo 任务」）。本轮全部为无构建的定向重放（prepare 0.7 s 级、verify 与套件消费已绑定产物），负载不改变任何结论；逐例计时在最慢档如实呈现。

| 运行 | 结果 | 计时 |
|---|---|---|
| 复审 `prepare`（work 二进制 → `review/packages`） | exit 0，控制包 `a69a8986…` 与 work 独立准备**相同** | **0.720 s**（work `elapsed_seconds` 0.674，同量级） |
| 复审 `prepare`（复审自构建二进制 → `review/packages2`） | exit 0，控制包摘要仍 `a69a8986…`（第 4 次独立打包） | 0.619 s |
| 独立 `verify` ×3（work 二进制，fresh home） | 每次 exit 3、`ape_public_path_blocked` | 1.13/1.15/1.22 s*（*含计时用 python 启动两次，实际探针耗时低于此；套件 V-01 含全部测试工作为 1.21–1.25 s） |
| `python -I tests/test_111_ape_public.py` 第 1 轮 | **3/3 OK** | 总 **2.621 s**；V-01 1.252、V-02 1.288、V-03 0.010 |
| 第 2 轮 | **3/3 OK** | 总 2.507 s；V-01 1.209、V-02 1.224、V-03 0.006 |
| 第 3 轮 | **3/3 OK** | 总 2.519 s；V-01 1.250、V-02 1.192、V-03 0.007 |
| 缺失准备场景（env 指向不存在路径） | 3/3 FAILED，0.001 s，每例 `preparation failure: prepared probe missing (…); run: <精确两行命令>` | named preparation failure，路由回构建阶段，非混淆报错 |
| 复审冷构建（提交源，dev profile，`--target-dir` 在 scratch） | exit 0，二进制 `18d94b10…`，37 913 088 字节 | 1 m 31 s（13 个他方 cargo/rustc 并行下；work 冷构建 74 s） |

新增 3 例的 ≤10 s 判定：三轮逐例最慢 **1.288 s**（work 申报 V-01 最慢 1.62 s，同量级），无一次超限。

## 摘要与完整性核验（判据 3）

与 Plan §9 逐项比对，全部相符：

| 项 | §9 申报 | 本会话实测 |
|---|---|---|
| 源 A | `ca865e23…`（55 字节） | `ca865e233e2a…32ffc`，55 字节 ✅ |
| 源 B | `55e040be…`（55 字节） | `55e040be40a5…78f68`，55 字节 ✅ |
| ABC A | `3ddb7af6…`（267 字节） | `3ddb7af64a4a…b5425`，267 字节 ✅ |
| ABC B | `ab89f0fe…`（267 字节） | `ab89f0fe993d…184cd9`，267 字节 ✅ |
| 对照包 | `a69a8986…`（1 086 字节） | `a69a898656a2…e1f3c2`，1 086 字节 ✅（4 次独立打包相同） |
| 探针二进制 | `1c9546ab…`（37 913 088 字节） | prepare.json 绑定值与实测 sha/字节数一致 ✅ |

打包器确定性：work prepare、复审 prepare ×2、verify 内重打包，四处控制包字节全部相同。

## 复审自有反例（期望 vs 实际，全部在 review scratch 副本上）

| ID | 输入/设置 | 期望 | 实际 |
|---|---|---|---|
| T-1 | 载荷副本 `payloads/musk-probe-a/probe.abc` 第 100 字节翻转 | 拒绝且命名 | **一致**：exit 3、`failed`、`stale preparation: …probe.abc sha256 ac280245… != prepared 3ddb7af6…`，五阶段全 null |
| T-2 | prepare.json 控制包 sha 改为 `f`×64 | 对照阶段失败且命名 | **一致**：exit 3、`failed`、`control package identity mismatch … repack_matches=false` |
| T-3 | prepare.json `probe_binary_sha256` 改 `0`×64（套件 V-02） | 拒绝陈旧准备 | **一致**：`failed` + `stale preparation … probe binary sha256 …; rerun: <命令>` |
| T-4 | 复审自构建二进制（`18d94b10…`）对 work 的已准备目录 verify | 真实陈旧二进制被拒 | **一致**：exit 3、`stale preparation: probe binary sha256 18d94b10… differs from the prepared one; rerun prepare` |
| T-5 | home 预置伪造收据 `{"outcome":"pass","forged":true}` 后 verify | 收据被覆盖，结论不被伪造 | **一致**：文件被重写为真实收据，`outcome: ape_public_path_blocked` |

保管链说明（走读核实）：`verify` 消费的每样东西都经哈希绑定（prepare.json → 二进制 sha、3 份 ABC、3 份 manifest 全文比对）；盘上对照 `.apepkg` 本体 verify 不读（由它从绑定载荷重打包），该文件的篡改由套件 V-03 的独立哈希复核与自研 `parse_apepkg`（magic/头/条目哈希）兜住——链路无缺口。

## 发现

| ID | 严重度 | 违反的判据 | 复现输入 | 期望 / 实际 | 位置 |
|---|---|---|---|---|---|
| F-1 | S4（非阻塞） | 无违反；README 表述精度 | `verify` 后 `cmp <home>/ape_public_receipt.json <stdout 重定向>` | README 写「one document, byte-identical」/ 实际 stdout = 文件 + 末尾一个 `\n`（`println!` 所加），文件 4045 字节、stdout 4046 字节；JSON 文档等价（套件按解析后对象比较，不受影响） | `README.md:63-64`、`main.rs:346`；最小跟进：README 改为「same JSON document（stdout 多一个 println 换行）」或文件同样带尾换行 |
| F-2 | S4（非阻塞） | 无违反；注释陈旧 | 读 `Cargo.toml` 注释 vs README vs prepare.json | 注释记录的提交 `8d5165e00d…` 是撰写时刻快照，README/收据为 `971b5bd9…`，现 HEAD 已 `fe20b6f5…`——三者 `crates/` 无差异，无实质影响，但注释里的哈希会误导后来者以为它是「锚定提交」 | `Cargo.toml:11`；最小跟进：注释改为「authoring-time snapshot; runtime receipt records the true identity」或去掉哈希只留日期 |
| F-3 | S4（非阻塞） | 无违反；行号漂移 | 对照 §9「pkg.rs:53-73，第 74 行拒绝」 | 当前 HEAD 实测：`matches!` 白名单在 `pkg.rs:53-72`，拒绝在第 74 行——内容逐点相符，仅区间端点差 1 行 | `docs/plans/111-…md` §9；随上游切片顺手校正即可 |
| F-4 | S4（非阻塞） | 无违反；套件美观问题 | 缺失准备场景运行 `report_timings()` | 全部用例失败时计时表仍对 0.000 s 打 `OK` 门标——失败本身由 unittest `FAILED` 明确表达，无误导风险，仅门标在失败轮无意义 | `tests/test_111_ape_public.py:298-304`；可选：失败轮门标改 `n/a` |

风险备忘（供上游切片与后续调度参考，非缺陷）：

1. **Cargo 路径钉死主检出**：Cargo 路径依赖不能取环境变量，AGENTS.md 解析序被静态化（组内无兄弟 worktree 可用，README/Cargo.toml/main.rs 三处均写明规则与迁移方法；运行时收据每次重录上游 commit 与 `crates/` dirty）。这是**本机布局绑定的仓内探针**：依赖迁移或他人克隆会构建失败——失败是快速而明确的（路径不存在），且身份漂移可从收据察觉。上游切片合入后，若消费方 relocates 依赖，需同步改 `Cargo.toml` 与 `main.rs` 的 `AUTO_LANG_ROOT`。
2. **38 MB 探针二进制与 1581 行锁文件**：二进制只在 scratch（`--target-dir` 指向 plan-artifacts），不入仓；`Cargo.lock`（172 个包）入仓是 `--offline` 可复现的代价，属探针独立工具链的合理隔离（README 明写不并入 `harness/prepare.py` 的 musk-next 链）。
3. **日常套件对 scratch 产物的依赖**：新鲜检出 → 三例全 FAILED 但每例给 `preparation failure` + 精确重建命令（实测），是清晰的准备失败而非混淆报错；`MUSK_APE_PUBLIC_PROBE`/`MUSK_APE_PUBLIC_PACKAGES` 可重定位。

## 冻结文档增量核对

- 本次两提交的文档增量**仅 README**（`harness/probes/ape-public/README.md`，随实现入库）：exit 0/1/2/3 语义、四阶段+对照各自的公开入口与判据、当前上游的预期分支（具名阻塞的四个字段）、依赖身份与路径钉死规则、准备/验证命令、`prepare`/`verify` 的文件布局、套件消费方式——逐条与本轮实测一致；且明写「bytecode execution … can never close the new-point admission」「control … can never close the `harness.tool/v1` admission」。
- **无规范（`docs/specs/`）变更**——对 blocked 的 T-01 这是正确形态：SD-01/SD-02（`harness-ape-tools.md`）属 T-02+ 的契约，待上游提供有界公开执行链、四阶段全通过后再冻结；此刻写规范只会固化一个尚未存在的接口。
- 无 Design/Roadmap 改动，无 `supersedes/new_spec_components` 写入需求。本文为唯一新增文档。

## 上游依赖（阻塞所需的确切变更）

- 白名单：`D:/autostack/auto-lang/crates/auto-ape/src/pkg.rs`，`Contribution::verify_decl`（fn 在第 49 行），`matches!` 白名单第 **53–72** 行（`SYNTAX`/`OUTLINE`/`COMMAND`/`DIAGNOSTICS`/`ACTION`/`UI_PANEL`/`UI_STATUS`/`UI_SETTINGS`/`UI_EDITOR_TAB`/`LANG_INTELLIGENCE`/`LANG_LSP`/`PROCESS_TASK`/`DIFF_FILTER`/`DIFF_PROVIDER`/`SYNTAX_V2`/`FOLDING`/`DECORATION`/`TOOL_COMMAND` 共 18 点），第 **74** 行 `return Err(Error::Compatibility(self.point.clone()));`。`harness.tool/v1` 不在列；上游两 crate 源码 `grep -rn "harness.tool"` 零命中。
- 最小被拒 manifest（收据内嵌原样，`prepare` 产物 `manifests/musk-probe-a/plugin.atom`）：

  ```at
  {
    schema: "ape.plugin/v2"
    id: "musk-probe-a"
    version: "1.0.0"
    host: "musk-harness"
    contributes: [
      { id: "probe", point: "harness.tool/v1", suffixes: [".musk-probe-a"], payload: "abc", file: "probe.abc" }
    ]
  }
  ```

- 拒绝链（实测走读）：`pack_apepkg`（`store.rs:1650`）→ `decode_declaration` → `declaration.verify()` → `verify_decl` → 第 74 行 `Compatibility`。宿主侧 `ExtensionRegistry::register`（`lib.rs:633`）对该点成功——上游切片只需动清单白名单并提供有界公开执行入口；准入由包声明白名单把守，不由注册表。
- 解除条件（§5/§10 既有约定）：上游切片把 `harness.tool/v1` 加入清单并提供有界公开执行入口后，同一探针在四阶段复跑全部通过（套件对 pass 分支的完整判据已就位），才可派 T-02；在此之前对照点与直接 AV 执行的成功不构成开工凭证。

## 剩余收口门（不属本 phase 复审）

1. 本 phase pass 只授权该切片按约定 scoped landing；Plan 状态保持 `blocked`（T-02–T-06 等待），§9 增补 `stage: review` 回执并链接本文（主检出办理）。
2. 上游 auto-lang 切片（独立 worktree）：清单白名单 + 有界公开执行入口。
3. M1 真实闭环（第二次模型请求、V-03–V-05）仍全部待做；AC-01–04 保持未勾。

## 复审身份与 limits

独立 phase 复审 agent（ZCode CLI，GLM 承载的独立上下文；与实现会话无共享状态）。**未复核/复用项**：work 会话的 4 次套件运行计时（1.62/1.35/1.18/1.13 s）按 §9 回执复用（本轮 3 次独立重跑同量级，方向一致）；冷构建 74 s 申报未复跑（本轮在更重负载下 91 s 实测同量级）。除上述外，本文全部证据为本会话亲手执行；上游身份三提交的 `crates/` 等价性、白名单内容、打包器拒绝链、确定性（4 打包同摘要）、六项摘要绑定、五项篡改反例、缺失准备场景均为本轮直测。反例输入已内联于本文，可逐字复现（scratch `D:/autostack/plan-artifacts/plan-111/review/` 为其可执行形式，merge 时随 scratch 一并清理）。

## T-01 增量复审 · 安装代次修正（`76cd927`）

- 增量范围：分支自主检出 `b50098d` 重开（前切片已随 `788bce6` 快进落地，含本文 v1），HEAD **`76cd92754ee886294a7cdf98b87be8096f98c47c`**（"fix(probe): expect the catalog revision as the install generation"）。`git diff b50098d..76cd927` 恰 2 个文件 **+6/−2**：`src/main.rs` 在 `fresh_ok` 判据加注释并把 `fresh_b` 期望 1→2；`README.md` 的 `install_retrieve` 行改为「fresh-install generations follow the store's catalog-revision order（空 home 首装 1、次装 2）」。树净；复审全程无实现写入，上游只读（`crates/` 每次检查都干净）。
- **代次语义（上游亲手读证）**：`PackageStore::apply_with`（`crates/auto-ape/src/store.rs:977`）取 `generation = catalog.revision.checked_add(1)`（1000-1003），Install/Update/Rollback/Authorize/Revoke 各命令把 `record.generation = generation`，收尾 `catalog.revision = generation`（1156）——即 **generation 就是目录修订计数，每条命令恰好 +1**；`ApeHostSdk::sideload`（`host_sdk.rs:142`）经 `sideload_apepkg`（`marketplace.rs:213-219`）恰好一次 `apply_with(Install)`；`select_contribution`（`store.rs:732`）返回 `record.generation`（746）。空 home 序列：装 A→1、装 B→2（B 的安装不改 A 的记录）——`fresh_a==1 && fresh_b==2` 与语义精确相符；本会话实测同一序列里 revoke A→3、authorize A→4，B 在 A 撤权期间保持 2，重开后 4/2（相对判据全保持）。
- **绝对值 vs 相对值**：探针可达路径每次 `verify` 都用全新 home（套件每例 mkdtemp），计数从 0 起，绝对值确定。绝对 1/2 实为「起点锚 + 增量」双重判据，**强于**纯相对 `b==a+1`：后者会放过脏 home（如 a=5,b=6）而掩盖复用误用；home 复用时绝对判据响亮失败（对已装包 Install 报 Conflict 或代次不符→stage failed），**不会假通过**。与 store 计数语义的耦合是有意的、且已写进代码注释与 README——上游若改语义，探针在 pass 分支响亮失败，这正是探针应有的行为。维持现状即可，无需改相对式。
- **是否弱化检查**：否。旧 `1 && 1` 在真实 store 语义下**不可能满足**（第二次安装必然使 revision+1），是使 pass 分支不可达的死判据而非更严的判据；新判据严格更正确，其余合取项零改动，blocked 分支不经过阶段 3/4、完全未受影响（套件 `assertIsNone(install_retrieve/real_execution)` 原样）。
- **README 措辞**：现文准确；且正确地把 generation 从「与准备证据相符」的清单里移出（它是运行时计数器，不是准备产物）。
- **本会话实测（除注明外均为亲手执行）**：
  - **pass 分支（本会话自己的重放，非复用）**：用 what-if scratch 二进制向 review scratch 的**全新目录** `prepare`（0.778 s）+ `verify` → **exit 0、`outcome: pass`**，fresh 代次 a=1/b=2、A/B 输出 `M1-A`/`M1-B`、执行计数 1/1、非法载荷被拒（0 执行）、撤权后分派被挡（exec_b=1）、对照阶段 repack 相符；收据与 work 存档（`what-if/pass-proof/home/ape_public_receipt.json`，其代次同为 1/2）**仅差二进制 sha 字段**。what-if 副本源与提交源 diff 仅为文档化重定向（`AUTO_LANG_ROOT`→scratch 副本、钉住基提交 `697edee1`、收据多一字段）；三个 scratch-only 上游改动与 §9 记录一致（`pkg.rs` 白名单臂、`host_sdk.rs:15` 常量、`store.rs` `admit_candidate_for_point` 臂）。what-if 二进制为 work 所建，但其行为被本会话按已移植源语义实证（陈旧的修正前二进制会在 1/2 判据上失败）。
  - **blocked 分支（当前上游）**：复审自建提交源二进制 `0bec7928…`（dev profile，82 s）+ 全新 prepare → 套件 3/3 OK、2.197 s（V-01 1.064/V-02 1.074/V-03 0.004，占用 0）；另有 work 重绑二进制 `2230ebe4…`（与 scratch `prepare.json` 绑定相符）的三轮 3/3 OK：3.002/2.360/2.669 s，最慢例 **1.459 s**，每轮占用实测 0。控制包四次独立打包仍为 `a69a8986…`。
  - **上游时效**：`crates/` 在 what-if 基 `697edee1`、prepare 时 `5d1e15b8`、复审期间 HEAD `41b086c9`（"docs(plan-1333): confirm execution…"）与我构建时 `c96ee56d` 之间**逐字节相同**——what-if 结论对当前上游 `crates/` 仍然成立；上游仓全程无写入。
- **发现**：0 阻塞，无新增 S4。备注：work 的 what-if 二进制与重绑的 blocked 分支二进制均为 work 所建，本会话以「自建提交源二进制 + 全新 prepare + 套件」与「what-if 全新 prepare+verify 行为实证」双通道独立覆盖，不依赖其内部正确性的假设。
- **增量结论**：**pass**（phase 维持，绑定 `76cd927`）。该修正使 §9 预告的「重跑四阶段前先修探针代次期望」就位：上游 PLAN-1333 落地后即可在同一 scratch 位置复跑四阶段；本判定不解除 Plan 的 blocked 状态，T-02 仍待四阶段全通过后派工。
