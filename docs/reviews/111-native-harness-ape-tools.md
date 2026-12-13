# PLAN-111 阶段复审 · T-01 公开执行探针（具名阻塞）

> **当前最高结论**：见文末[「终审（T-05）」](#终审t-05)节——**pass**（reviewed_commit `11efa89`，PLAN-111 r5）。本文上方各节是 T-01 切片的 phase 复审与增量复审记录，按其各自被审提交保持不变。

- Plan：[111-native-harness-ape-tools](../plans/archived/pre-dsh/111-native-harness-ape-tools.md)，`plan_revision: 3`，`status: blocked`（§5 T-01 为契约，§9 载 work 回执；T-02–T-06 保持等待）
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

---

## 终审（T-05）

- Plan：[111-native-harness-ape-tools](../plans/archived/pre-dsh/111-native-harness-ape-tools.md)，`plan_revision: 5`，`status: execution_done`（§5 契约 = T-01 表格 + 「工具选择与分派边界」 + SD-01/02；§6 V-01–05；§7 AC-01–04；§9 载 work 回执与八项在途偏差）
- review_scope：**final**（T-05，owner_stage=review）
- 复审人：独立终审 agent（ZCode CLI 独立上下文，GLM 承载；非实现会话，与 T-01 phase 复审亦非同一会话；实现会话的内部检查不能替代本终审）。限制：只读实现与规范，不修改实现/测试/规范/Plan；唯一写入是本文（含文顶结论指针一行）及其文档提交；`D:/autostack/auto-musk` 主检出与 `D:/autostack/auto-lang` 严格只读（他人未提交改动在场）；两仓都不使用 `git stash`；任何位置不制造 junction/symlink（全程 ReparsePoint 扫描为零）；不 push、不 merge、不 rebase；scratch 仅在 `D:/autostack/plan-artifacts/plan-111/review/final/`（`ce_111.py` 12 组反例台与 `evil-pkg` Rust 辅助为其可执行形式，可复现输入均内联于本文）。
- worktree：`D:/autostack/.wt/musk-111/auto-musk`，分支 `plan-111-dev`，基线 `708e1f2`，**reviewed_commit `11efa896c6fa7f664192e27428d8a0ee8912b5b4`**。`git log 708e1f2..HEAD` 恰 5 个提交（`cac8ca9` 探针套件要求通过分支、`15f05de` 侧车+接缝+prepare+profile+Auto 接线、`dc4dfba` 第二停点+随宿主退出、`3b62d5b` 验收套件+测量入口、`11efa89` 规范+交叉引用），`git diff 708e1f2..HEAD --stat` 恰 20 文件 +4613/−59；复审全程树仅含未跟踪 `tests/__pycache__/`（`harness/rust/`、`harness/build/` 为忽略的再生产物），实现零改动。
- 探针与 108–110 未动证明：`git diff 708e1f2..HEAD -- harness/probes/ape-public/src/` **为空**（探针源逐字节相同，仅 README、Cargo.toml 注释与套件分支收紧）；`tests/test_108_native_harness.py`、`tests/test_109_agent_loop.py`、`tests/test_110_session_store.py` 三套件在同一产物上回归全绿（见计时表）——既有行为未被本计划改变。
- 语义基线：Plan r5 §5（T-01 表格、工具选择与分派边界）、§6 V-01–05、§7 AC-01–04、§9 work 回执与八项偏差；交付规范 `docs/specs/modules/harness-ape-tools.md`（随 `11efa89` 入库）；另触 `harness-run-loop.md`、`harness-host.md`、`harness-session-store.md`、Design 014 §5、M1 路线行。
- 依赖身份（本会话实测，读自 `harness/build/provenance.json` 并与提交源逐一哈希比对）：`auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`（sha256 `ce22a346…f35dcb37`）、`rustc/cargo 1.98.0 (797e8a9bc / 88d9e12ae 2026-08-18)`、`musk-next.exe` sha256 **`42c5706b2330c22c…be17765f`**（2 068 992 字节）、侧车 `musk-ape-tools.exe` sha256 **`161ff73f2933c9e8…e7f6ca`**（37 816 320 字节）、探针 `musk-ape-public-probe.exe` sha256 **`9547789f1463e082…`**（37 944 832 字节）——三者与 work 回执逐字节相同。provenance 绑定的 28 个来源哈希与本提交树**全部相符**（`prepare.py` 未重跑，按规约复用绑定产物）；`ape-tools.json`（侧车 prepare 收据）与 provenance 的 `sidecar` 段逐字段一致。Python 3.14。
- **上游依赖身份（关键复核，本会话 git 只读核验）**：auto-lang 主检出 HEAD **恰为 `dd91f3083ded5cb46e327ebbee5a06419989e0b1`** —— 与侧车构建时 provenance/`ape-tools.json` 记录的提交**相同**；`git status --porcelain -- crates/` 为空（dirty 列表 `[]` 属实；工作区脏项全在 `docs/` 与未跟踪 `rust/`，均不在 `crates/`）。`git diff d76215c954..HEAD -- crates/` 与 `git diff b5b5ae729d817..HEAD -- crates/` **均为空**，且两提交都是 HEAD 的祖先——探针收据提交、上游放行提交与当前 master 在侧车消费的整个 crate 闭包（`auto-ape`、`ace-av-core` 及其依赖）上**逐字节相同**，已构建侧车编译的正是 master 现在的内容，**无需重建重跑**。`harness.tool/v1` 白名单（`pkg.rs:73`）、`admit_candidate_for_point` 命令类臂、`digest()`=SHA-256（`store.rs:1232`）、`select_contribution` 的 `Conflict`/`Permission`/`generation` 语义（`store.rs:732-760`）均亲手读过，与侧车用法一致。路径钉风险如实记录：Cargo 路径依赖静态钉在 `D:/autostack/auto-lang`，新鲜检出/依赖迁址时构建会快速而具名地失败（收据每次重录上游提交与 `crates/` 脏态，漂移可察觉）。

### 结论

**pass**（reviewed_commit `11efa89`）。四条 AC 的验收证据以本会话亲手执行成立；新增 16 例连续 3 轮全绿、逐例最慢 **1.194 s**（work 申报最慢 1.612 s，同量级），远低于 10 s 门；V-05 由本会话独立重跑（42.75 s，五个真实样本）并与存档样本的原始文件逐项核对。复审自设 12 组区分性反例共 54 项检查全部符合契约，包括：公开 `compile_abc` 编译的真实 `main(input str) []int` 错签名 ABC 经侧车 opaque 安装后在分派准入被 `tool_bad_payload` 拒（执行数 0）、无停点钩子下借模型端 2 s 延迟把撤权插进快照与分派之间的真实竞态（`tool_revoked`，执行数 0）、侧车进程被杀后 turn 以 `ape_unavailable` 具名失败且不复活、随宿主强杀的 kill-on-close Job Object 实测回收、运行目录复用清空陈旧 `ape/*.req`、畸形请求不楔住串行服务、双 `tools.ape` 与 `bad_tool_config` 配置拒绝、>64 KiB 参数在 109 流字节上限处 `output_limit` 拒绝。发现 **0 个阻塞项**，3 项 S4 非阻塞（见发现表）：最实质的 F-1 是分派准入表漏列上游 store 读完整性校验先于摘要比较的拒绝路径（`ape_integrity` 作为调用唯一结果结算）——行为安全（不执行、计数 0、下一进程快照以同名码失败收敛），仅规范表不完整。八项在途偏差逐一判定为**可接受**（理由见下），无未经批准的契约变更，无 needs_replan 项。

### AC → 证据对照

| AC | 判据 | 实测证据（除注明复用外均为本会话亲手执行；用例名后为断言实质，非仅名字） | 结果 |
|---|---|---|---|
| AC-01 | 新点公开执行已签收；同一原生产物对两个真实受检、已安装 ABC 包执行出不同结果；CLI 与第二次模型请求可查 | 探针链：`test_111_ape_public` 3/3，收据要求 pass 分支（以 `git merge-base --is-ancestor` 对放行提交 `b5b5ae729d` 判定，无法判定即失败），pack_a/pack_b 均 ok、安装代次、`payload_matches_prepared`、A/B 输出与执行数 1/1 断言在套件内。端到端：`test_v01_switch…`（0.510 s）——同一 profile 形状仅换绑定（A→B，各自 `package_file` 安装+授权），`tool/result` 分别为 `{"text":"M1-A"}`/`{"text":"M1-B"}`；**实际捕获的第 2 请求** `messages[2]` 逐字段等于 `{"role":"tool","tool_call_id":"call-1","content":…}`；公布的 tools schema 逐字段等于 §5 的 schema；外部执行计数 1/1；两次运行仅 provider 绑定不同 | ✅ |
| AC-02 | 安装、参数、执行阶段拒绝可分辨；权限与版本验证实际约束分派 | 7 个 Rejections 例（0.054–0.254 s）：错版钉 `tool_version_mismatch`（requests 0/dispatches 0/计数 0）；wrong-host `ape_incompatible`、损坏包 `ape_integrity`（计数 0）；跨运行撤权在快照拒绝 `tool_not_authorized`；`tools.probe`+`tools.ape` → exit 2 `tool_provider_conflict`（id=tools，`<home>/ape` 不存在）；schema 非法参数 `bad_tool_args`（`tool/call` 0 条、计数 0）；停车后撤权 → 该调用唯一结果 `{"code":"tool_revoked"}`、**准入保持计数 0**、随后快照失败收敛；停车后取消 → exit 130、`dispatches:0`、无 `tool/call`、计数 0。复审追加：双 `tools.ape` 同拒绝（CE6）；`bad_tool_config` 缺 signature 与非 none 策略均 exit 2 带 `field`（CE11）；**无钩子真实竞态**（CE8，模型端延迟 2 s 窗口内经运行目录提交 revoke）→ 结果恰 `{"code":"tool_revoked"}`、计数 0 | ✅ |
| AC-03 | 受控超限、取消及重启产生确定结算；模型历史只反映唯一结果 | `test_v03_budget…`（0.369 s）：`MUSK_TEST_APE_FUEL=1` 在真实准入、真实执行的字节上耗尽 → 唯一结果 `{"code":"tool_budget_exhausted"}`、turn completed（requests 2/dispatches 1）、**计数 1（模块真的跑了）**；`…oversized_and_nonconforming…`：超限与非 conforming 结果均 `bad_tool_result`，第 2 请求 tool 消息逐字段核对，两轮后计数 2；`…repeated_call_ids_execute_again…`：两 turn 同 call id → 计数 2（无缓存/替换）；`…generation_changed…`：revoke+authorize 推进代次 → `tool_generation_changed`、计数 0。复审追加：错签名 ABC（CE1）与摘要一致的损坏字节包（CE2）在分派准入 `tool_bad_payload`、计数 0；超限 `.out` 从不发布（CE10） | ✅ |
| AC-04 | 新进程闭环、重启恢复、测量可重放；已完成工具不重跑 | `test_v04_next_process…`（0.650 s）：新进程续跑 turn 2，恢复请求带 turn 1 已结算历史（user/assistant/tool 顺序与内容精确），计数恰 2；`…kill_after_commit…`：`after-ape-commit` 强杀 → 恢复把已提交调用收口 `tool_outcome_unknown`、绝不重跑（新 turn 自己的调用计数 1，旧的保持关闭）；`…kill_at_snapshot…`：`before-ape-dispatch` 强杀 → turn 1 interrupted、无任何工具事件、turn 2 真实执行一次；`MeasurementEntry`：`--selfcheck` 0.311 s（150 轮/1050 事件/CRC 逐帧通过）。V-05 五样本由本会话独立重跑并核对存档（见下） | ✅ |

### 本会话实测命令与计时（占用如实记录）

机器占用：开工核查发现另一 agent 的 auto-lang PLAN-1335 review merge-gate（`fixed-tests.py --prepare-only` 的 cargo/nextest/rustc 批次，9–10 进程），按 test-discipline 以 ≤60 s 有界轮询等待约 17 分钟，12:27:22 计数归零（CLEAR）后才启动统一运行；以下计时均为空窗。**`harness/prepare.py` 未重跑**：28 个绑定来源哈希逐一重算全部相符、三个二进制哈希与回执逐字节相同，本轮全部测试消费的就是 work 申报的那组产物。

| 运行 | 结果 | 计时 |
|---|---|---|
| `python tests/test_111_ape_tools.py -v` 第 1 轮 | **16/16 OK** | 总 **6.317 s**；逐例表：最慢 `test_v04_kill_at_snapshot…` **1.194 s**，次 `…repeated_call_ids…` 0.846 s、`…next_process_resumes…` 0.650 s，其余 ≤0.6 s |
| 第 2 轮 | **16/16 OK** | 总 5.325 s，无 OVER 门标 |
| 第 3 轮 | **16/16 OK** | 总 8.844 s，无 OVER 门标 |
| `python tests/test_111_ape_public.py` | **3/3 OK** | 总 2.651 s；最慢例 1.401 s |
| `python tests/test_110_session_store.py` | **14/14 OK** | 6.761 s |
| `python tests/test_108_native_harness.py` | **18/18 OK** | 1.997 s |
| `python tests/test_109_agent_loop.py` | **21/21 OK** | 17.724 s |
| `python -I tests/measure_111_closure.py`（V-05，本会话独立一轮） | exit 0，五个样本全 completed | 全程 **42.75 s**；首事件 0.813–1.305 s，单进程墙钟 5.53–11.11 s，进程树峰值工作集 13.83–14.21 MB，`inspect` 恢复 0.698 s |
| 复审反例 `ce_111.py`（12 组 54 检查）+ `evil-pkg` 构建 | 54/54 记录在案 | 反例台全程 15.5 s（单例 0.1–11.2 s）；`evil-pkg` 冷构建 7.29 s（dev profile，依赖复用 plan-111 共享 target，属复审工具非验收路径） |

新增 16 例的 ≤10 s 判定：三轮逐例全部 ≤1.194 s（work 申报最慢 1.612 s，同量级），无一次超限；两套件均无可达构建路径（`PREPARE_COMMAND` 只出现在错误消息字符串里，套件 `setUpClass` 逐轮重验 provenance 绑定），缺失/陈旧准备给具名 preparation failure。

### V-05 可重放性核验

- **本会话独立重跑**：`measure_111_closure.py` 一次完整五样本（42.75 s）：fixture 150 已结算无工具轮次/1050 事件/163 917 字节逐帧 CRC 通过；五个新进程新运行目录全部 exit 0、各自恰追加 1 个 turn（151→155）7 事件；首事件 0.81–1.30 s、墙钟 5.5–11.1 s、峰值工作集 13.8–14.2 MB、`inspect` 恢复 0.698 s——与 §9 申报的量级一致。样本报告落盘 `measure-111/`。
- **存档样本对原始文件核验**（选绑定交付二进制的 `samples-20261211-120604.json`）：报告绑定 `musk-next` `42c5706b…`（2 068 992 字节，即交付产物）与侧车 `161ff73f…`；scratch 目录在盘，`journal.jsonl` 实测 238 322 字节 = 报告 `journal_bytes_after`，1085 条事件 seq 连续、末事件 `turn/end{completed,requests:1,dispatches:0}`（turn 155），`run-1..5` 与 `run-inspect` 目录在盘，`artifacts` 五项与盘上字节一致——**五个样本是真实文件、逐次有记录**。另两份更早存档（11:44/11:45）绑定中间构建 `4c02b7d5`（2 066 432 字节），属历史轮次，被交付轮取代；§9 引用的数值与交付轮一致。

### 复审自有反例（期望 vs 实际；scratch `ce_111.py` 可复现）

| ID | 输入/设置 | 期望（据 Plan §5/规范） | 实际 |
|---|---|---|---|
| CE1 | 公开 `compile_abc` 编译的真实 `main(input str) []int` ABC（311 字节），以正确条目/贡献/根摘要打成 `harness.tool/v1` 包，经侧车 open→install→authorize→select→dispatch | 打包与安装 opaque 放行（上游准入不校验入口签名）；分派准入拒绝且计数 0 | **一致**：`ok installed 1`、select 返回完整快照、dispatch → `err tool_bad_payload`、`stats` → `{}`（与上游 PLAN-1333 复审的 `wrong_signature_abc` 反例行为互证） |
| CE2 | A 的 ABC 翻转 1 字节、全摘要链重算的一致性包 | 安装 opaque 放行；分派准入拒绝（ABC 解码校验和）、计数 0 | **一致**：install `ok installed 1`、dispatch → `err tool_bad_payload`、计数 0 |
| CE3/F-1 | 安装真 A→快照→篡改 `<home>/ape/hosts/musk-harness/<digest>.blob` 一字节→dispatch | 规范准入表：`tool_generation_changed` | **观察 F-1**：`err ape_integrity`（上游 store 读在摘要比较前做完整性校验）→ 作为该调用唯一结果结算、计数 0；下一进程快照以 `ape_integrity` 失败 exit 1（requests 0/dispatches 0）。行为安全，规范表漏列，见发现表 |
| CE4 | 停车子进程的侧车被 taskkill 后放行 | turn 以 `ape_unavailable` 基础设施失败退出 1；无复活 | **一致**：exit 1、journal 尾恰 `step/end{failed,ape_unavailable}`+`turn/end{failed,ape_unavailable,requests:1,dispatches:0}`、计数 0、同进程不重启侧车 |
| CE5 | 停车时侧车在位（正控）→ 强杀宿主 | kill-on-close Job Object 回收侧车 | **一致**：停车时侧车恰 1 个（按命令行匹配运行目录）；宿主杀后 5 s 内归零 |
| CE6 | profile 同时含两个 `tools.ape` 服务 | exit 2 `tool_provider_conflict`（id=tools）、零请求零安装零执行 | **一致**：rc=2、stderr 恰该码、`<home>/ape` 不存在、0 条已提交事件 |
| CE7 | 运行目录预置陈旧 `stale.req`/`stale2.req` 后复用 | 启动清空 `ape/`，陈旧请求永不重发 | **一致**：运行正常完成、无 stale ack、计数 1。CE7b：对活侧车注入无换行 req、坏操作 req、非 UTF-8 req → 坏操作即答 `err ape_bad_request`，另两种永不回答但**不楔住**（后续 `stats` 照常应答、运行完成、计数 1） |
| CE8 | 无任何 `MUSK_TEST_*` 钩子；模型端首事件延迟 2 s，窗口内经运行目录提交 `revoke|musk-probe-a` | 分派准入时重读授权 → 该调用唯一结果 `{"code":"tool_revoked"}`、计数 0；随后快照失败收敛 | **一致**：结果恰 `{"code":"tool_revoked"}`、计数 0、turn 终态 `{failed,tool_not_authorized,requests:1,dispatches:1}` exit 1——**停点钩子之外的真实竞态路径成立** |
| CE9 | 工具调用参数 ~70 KiB（单帧） | 109 流字节上限 → `output_limit`，无分派 | **一致**：exit 1、step/end 恰 `output_limit`、无 `tool/call`、计数 0（「参数各限 64 KiB」的实际执行点在 109 已冻结的流上限处） |
| CE10 | `MUSK_TEST_APE_RESULT=oversized` | 超限输出不越接缝；结算为唯一结果 `bad_tool_result` | **一致**：结果与第 2 请求 tool 消息逐字段精确、计数 1（模块真的跑了）、`.out` 文件不存在 |
| CE11 | `tools.ape` 缺 `signature` / `signature:"tuf"` | `bad_tool_config` exit 2，`id` 为服务 id、`field` 指名 | **一致**：两态均 `{"code":"bad_tool_config","id":"ape","field":"signature"}`、`<home>/ape` 不存在 |
| CE12 | 同一 id 先装真 A 再装不同字节包（`package_file` 换成篡改件） | 规范既定解释：`Conflict` 指向本包 id → `ok present`，保留已装字节 | **一致**：`ok installed 1` → `ok present`，快照摘要不变。已装字节不被替换（安全），但盘上 `.apepkg` 与已装字节不比对——S4 备忘 |

### 发现

| ID | 严重度 | 违反的判据 | 复现输入 | 期望 / 实际 | 位置 |
|---|---|---|---|---|---|
| F-1 | S4（非阻塞） | 规范「分派准入」表漏列一个可观察拒绝路径 | 快照后篡改已装载荷 blob（`<home>/ape/hosts/musk-harness/<digest>.blob` 翻转 1 字节），再 dispatch | 期望（按表）：`tool_generation_changed` / 实际：`ape_integrity`——上游 store 读载荷时先做条目完整性校验（`store.rs::verify_digest`），先于侧车的快照摘要比较。行为安全：不执行、计数 0、结果恰一条 `{"code":"ape_integrity"}`、下一进程快照同名失败 exit 1 收敛（CE3+follow-up 实测） | `harness/ape-host/src/main.rs:558-563`（`read_contribution_payload().map_err(install_code)`）、`harness/src/agent/turn.at:235`（仅 `ape_unavailable`/`ape_bad_snapshot` 终止 turn）、`docs/specs/modules/harness-ape-tools.md` 分派准入表；最小跟进：规范准入表补一句「准入时的 store 读失败（`ape_integrity`/`ape_io`）结算为该调用唯一结果内容 `ape_*`，并由下一步快照以同名码失败收敛」，或侧车把 `Integrity`/`Resource` 映射为 `tool_generation_changed`——随下一 slice 顺手落账即可 |
| F-2 | S4（非阻塞） | 无违反；既定「ok present」解释的完整性边界 | 同一 id：先装真 A，再把 `package_file` 指向不同字节的包重装（CE12） | 期望：无承诺（规范已写明该解释与「目录唯一写者是本侧车」前提）/ 实际：`ok present` 且已装字节保持原样、盘上包文件与已装字节**从不比对**。fixture 面、开发期便利；版本钉或摘要绑定场景不受影响 | `harness/ape-host/src/main.rs:482-486`、`docs/specs/modules/harness-ape-tools.md` 步快照节；最小跟进：`ok present` 时比对包文件摘要或在规范已知限制里加一行，随下次触碰侧车时办理 |
| F-3 | S4（非阻塞） | 规范承诺的 `bad_tool_config` 无已提交验收用例（review-only 覆盖） | `tools.ape` 缺 `signature`、`signature:"tuf"`（CE11）；侧车被杀的 `ape_unavailable` turn 失败（CE4） | 期望：exit 2 带 `id`+`field` / 实际：行为正确（CE11/CE4 亲手证实），但 `tests/test_111_ape_tools.py` 未固化这两态 | `tests/test_111_ape_tools.py`；最小跟进：work 顺手补 2–3 个秒级用例（bad_tool_config 两态、可选侧车死亡态），不构成交付阻塞 |

### 八项在途偏差的逐项判定（§9「随 execution_done 交复审的项」+ 计划文本之外的落点）

| # | 偏差 | 判定 | 依据（本会话实测） |
|---|---|---|---|
| 1 | 预算耗尽用宿主自有 `MUSK_TEST_APE_FUEL` 覆盖而非会循环的插件 | **可接受** | 上游公开文本入口只接受单返回体（`compile_text_str_abc`/`compile_abc` 均单入口编译，无循环语法面）——「受控循环插件」在该能力面上不可表达；耗尽发生在真实准入字节的真实 AV 路径上（fuel=1 → `tool_budget_exhausted`、计数 1、唯一结算、turn 继续），比伪造插件更接近真实语义。§9 与规范已知限制均如实记录 |
| 2 | 重复 call ID 再执行一次（无结果缓存） | **可接受** | V-03 原句保护的不变量是「不被另一个执行实例代替」——无缓存正是该不变量（缓存会让旧结果跨进程重放）；续跑不重跑已结算调用由 v04 实测保持；「重复 ID 执行前拒绝」（Design §4/109）管的是同一步内串行声明的去重，非跨 turn 语义。计数 2 是唯一可观察判据且已固化 |
| 3 | `tool_provider_conflict` 为配置拒绝（exit 2） | **可接受** | 「步启动前报告」的字面被更严格满足：turn 打开前报告，0 请求、0 安装、0 执行（套件 + CE6 实测）；逻辑语义不变（同一逻辑名唯一提供方）。已写进规范 |
| 4 | `signature` 只准入 `none` | **可接受** | 上游 `sideload` 路径（`sideload_apepkg` → `apply_with(Install)` + admit 闭包）确无签名校验（亲手读证）；完整性由条目摘要、贡献摘要与 owner 深校验构成；规范「签名策略」段落如实（未来的策略走上游 trust 配置另立切片）。非 `none` 值配置期即拒（CE11） |
| 5 | 版本钉是唯一可观察的错版拒绝 | **可接受** | wrong-version 包上游照样打包安装（`ape-tools.json` install_smoke `ok:true` 实证），故唯一可观察判据就是驱动的钉检查；套件断言 `tool_version_mismatch` + requests 0 + 计数 0。上游语义决定，非本计划弱化 |
| 6 | 错误码分 `ape_*`（终止 turn）/`tool_*`（唯一结果结算） | **可接受，附 F-1** | 分层与 109 结算哲学一致、§9 如实记录；一个精度缺口是分派准入路径的 store 读失败以 `ape_integrity` 结算为结果内容（F-1，S4），`ape.at` 头注释「ape_* … fail the turn before any dispatch」对该路径字面过宽——两处文档随 F-1 一并收紧 |
| 7 | 额外停点 `after-ape-commit` | **可接受** | 测试面增件：为 110 同款「提交后强杀 → `tool_outcome_unknown` 绝不重跑」语义提供停车点；v04 三断言实测成立；已写进规范验收钩子表 |
| 8 | 64 KiB 结果上限在侧车按字节判定 | **可接受** | 与 Auto 运行时 65 536 字节读界的接缝约束一致（超限字节本就过不去）；侧车拒绝 + 驱动复检双层（套件 + CE10 实测 `.out` 不存在）；参数侧同一 64 KiB 由 109 流上限执行（CE9）。规范把理由写清 |

### 规范与冻结文档增量核对

- `docs/specs/modules/harness-ape-tools.md`（SD-01/02）逐节与实测一致：运行目录接缝与 `ape/` 启动清空（CE7）、操作集与答案码、`tools.ape` 设置与 `bad_tool_config`/`tool_provider_conflict` exit 2（CE11/CE6）、步快照字段与绑定/版本检查、分派准入复查表（除 F-1 漏列一条外逐行实测相符）、执行计数先于执行落盘、签名策略段（上游 sideload 不验签——亲手读证为真）、`MUSK_TEST_*` 钩子表、准备阶段与 provenance 绑定、恢复语义（`tool_outcome_unknown`/interrupted 两停点收口）、已知限制（含「没有循环耗尽预算的插件」的如实说明）。**无未经批准的契约变更**——`tool_provider_conflict` 提前到配置期（偏差 3）与结算分层（偏差 6）均已写入规范正文而非只留在 §9。
- 交叉引用：`harness-run-loop.md`（`tools.ape` 提供方与 APE 结算一行）、`harness-host.md`（io_service 侧车拉起/回收一行）、`harness-session-store.md`（停点归属 `tools.probe` 路径的澄清）、Design 014 §5 实现锚点段（上游 opaque 准入 + 侧车消费形态 + kill-on-close）——逐条与代码分工一致。M1 路线行已标「已交付」并指向 `docs/plans/archived/111-…`：该归档路径在 merge 前不存在，属 108/109/110 先例中的**可接受前瞻链接**，由 merge 落地（见收口门）。
- 探针改动恰为文档/测试收紧：`harness/probes/ape-public/src/` 零 diff；README 更正「当前上游预期」为按 `b5b5ae729d` 祖先判定双分支；Cargo.toml 注释改为「authoring-time snapshot，运行时收据为准」（正是 T-01 phase 复审 F-2 要求的整改）；套件新增 pass 分支强制与 pack/payload 断言。
- 本次终审提交的文档增量：仅本文（含文顶结论指针一行）；Plan §9 的 `stage: review` 回执按授权留给调度者在主检出办理。

### 剩余收口门（merge 所有）

1. Plan §9 增补本终审 `stage: review` 回执并链接本文（主检出办理；本复审按授权不触碰 Plan）。
2. rebase 后 `wt-guard.ps1` clean、`--ff-only` 快进合回、worktree 与分支清理、组目录删除。
3. M1 路线归档路径落地（`docs/plans/archived/111-native-harness-ape-tools.md`）、正式交付报告、M1 回执汇总（依赖版本：auto-lang `dd91f308…`、auto `plan-890-verified-r7-t19-176-g5ad481d`、rustc/cargo 1.98.0）。
4. scratch 清理：`plan-artifacts/plan-111/review/`（含本终审的 `ce_111.py`、`evil-pkg`、occupancy 脚本）与两轮历史测量样本按 merge 决定处置；`packages/`、`ape-packages/`、`target/` 与交付轮测量样本为具名持有产物，其释放条件沿用 §9 r3 记录。
5. F-1/F-2/F-3 三项 S4 为非阻塞备忘，不进入 merge 门禁；建议随下一个触碰侧车/验收套件的 slice 落账。

### 复审身份与 limits

独立终审 agent（ZCode CLI，GLM 承载的独立上下文；与实现会话、T-01 phase/增量复审均无共享状态）。**未复核/复用项**：work 侧的套件三轮计时（最慢 1.612 s）、V-05 两轮历史样本（11:44/11:45，绑定中间构建 `4c02b7d5`）按 §9 回执复用，本会话以自己的三轮 16/16 与一轮五样本 V-05 独立覆盖同一判据面；`prepare.py` 全链（A2R 生成 + rustc 链接 + 侧车构建 + 包生成）本会话未重跑——以 28 个来源哈希、3 个二进制哈希、`ape-tools.json` 全部包哈希的重算相符替代；断电耐久按规范明文属发布平台另项；`execute_entry_text` 解释器内部对恶意字节的行为超出公开 API 可达面（准入以 CE1/CE2 与上游 1333 复审的 `wrong_signature_abc` 反例在门上拦截，解释器自身属上游 crate 的验收）。除上述外，本文全部证据为本会话亲手执行；反例输入可按文中描述逐字复现（scratch `D:/autostack/plan-artifacts/plan-111/review/final/` 为其可执行形式，merge 时随 scratch 一并清理）。

**终审结论：pass**（reviewed_commit `11efa89`）。PLAN-111 的四条 AC 在本会话独立成立，八项在途偏差全部判定可接受，0 项阻塞，3 项 S4 非阻塞备忘。
