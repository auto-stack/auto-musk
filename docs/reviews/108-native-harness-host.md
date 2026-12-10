# PLAN-108 终审 · 原生 Harness 启动、profile 与服务生命周期

- Plan：[108-native-harness-host](../../plans/108-native-harness-host.md)，`plan_revision: 2`，`status: execution_done`（`updated_at 2026-12-10T22:40+08:00`）
- review_scope：**final**（T-05，owner_stage=review）
- 复审人：独立终审 agent（ZCode CLI 独立复审上下文，非实现会话；实现会话的内部检查不能替代本终审）。限制：不得修改实现文件、不得触碰主检出、不得制造 junction/symlink、不得 push；trap→退出 70 路径仅静态核实未实际触发；T-01 桥接探针（`你好`/21 → `{"text":"你好","value":42}`）按 Plan §9 回执作为复用证据，未在本会话重放（最终产物的 Unicode argv 已另行实测，见 CE-14）。
- worktree：`D:/autostack/.wt/musk-108/auto-musk`，分支 `plan-108-dev`，基线 `ff1c8a4`，**reviewed_commit `a1e63a9`**（复审全程树干净，实现零改动；复审自查了 path/branch/HEAD/status）。
- 语义基线：Plan r2 §5–§8；交付规范 `docs/specs/modules/harness-host.md`（SD-01、SD-02）与 Design §3 构建入口段均随 `a1e63a9` 入库。
- 依赖身份（本会话实测）：`auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`，sha256 `ce22a3463e6c1548b47bcd7d37b8c03cfc232857c66f4e3c330478d1f35dcb37`（`D:/autostack/auto-man/target/debug/auto.exe`，`ace-candidate`）；`rustc 1.98.0 (88d9e12ae 2026-08-18)`。与 T-04 回执一致。

## 结论

**needs_fix**。AC-01/03/04 以本会话实测证据成立；AC-02 的五固定拒绝码、整条覆盖、脱敏与零激活均实测成立，但存在 1 个 S2 在契约内缺陷（F-1：解析器接受 `007` 等前导零裸整数并原样输出，stdout 不再是有效 JSON，违反冻结规范的无条件承诺）与 3 个 S3 规范精度缺陷。全部可复现、修复面小；不涉及其它 AC 的证据继续有效。

## AC → 证据对照

| AC | 判据 | 实测证据（本会话亲手执行，除注明复用） | 结果 |
|---|---|---|---|
| AC-01 | Auto 源、A2R 生成、冷链接、仓外独立运行 | `python harness/prepare.py` 本会话重跑（58.394s，exit 0）：`[a2r] project form: 9 modules`，proof `engine=a2r, a2r_dispatches=1, legacy_dispatches=0`；42/44 双模块探针冷链接执行 `value:42`/`value:44`，两 exe sha256 不同（负控有效）；`build/provenance.json` 绑定工具版本、源/生成物/二进制哈希与原始输出；`tests/test_108_native_harness.py` v01 三例（含复制产物到仓外、`PATH` 仅 System32 的受限运行）通过 | ✅ |
| AC-01 | 陈旧检测为具名准备失败 | 只读负控（对复审副本实施，不动工作树）：改动副本 `src/profile/parse.at` → 13/13 失败，消息 `preparation failure: stale preparation (src/profile/parse.at); rerun: python harness/prepare.py`；损坏副本 `build/musk-next.exe` → `stale preparation (build/musk-next.exe)`。套件确实消费绑定产物而非任意二进制 | ✅ |
| AC-02 | 分层、整条替换、同层重复、五码退出 2、脱敏、零激活 | 套件 v02 六例通过（本会话）。复审自有反例全部符合预期：CE-01 未知顶层字段 `unknown_field/field=foo`；CE-02 缺 `provider` → `unknown_field/field=provider`；CE-03 缺冒号 → `bad_schema/field=schema`；CE-04 自环 → `dependency_cycle, cycle=[X,X]`（首尾相同）；CE-05 含内置成员的环（profile 整条替换 B→requires C）→ `cycle=[B,C,B]`；CE-06 overlay 层内重复 → `duplicate_id/id=B`，跨层整条替换合法（B `source=overlay`、`token_env` 消失）；CE-08 CRLF 文件、CE-07 `//`/`#` 注释、尾逗号、`retries: 2`/`live: true` 原样输出均 exit 0；CE-12 无 overlay 时保留引用名、无秘密值；`inspect-config` 各拒绝与成功路径均零激活（无事件日志） | ✅（含 F-1 缺陷） |
| AC-03 | 三条时序、退出码、无重复释放、无残留 | 套件 v03 四例通过：成功序 `start:A,start:B,start:C,host.ready,stop:C,stop:B,stop:A,host.closed` 退出 0；B 失败序 `start:A,fail:B,stop:A` 退出 1 且 stderr 恰一行 `{"code":"service_start_failed","id":"B"}`；无效图在任何事件前退出 2；tasklist/netstat 按 PID 验证无残留进程与监听。复审自有反例：CE-15 `MUSK_FIXTURE_FAIL=A` → 事件恰 `['fail:A']`、退出 1；CE-09 五服务图启动序 `A,B,C,Y,X`、逆序释放 `X,Y,C,B,A`、`host.closed`、退出 0、每个 id 恰一次 stop | ✅ |
| AC-03 | fixture 资源计数与"B 回收自己的资源"判定 | 见下文[专节](#fixture-资源主张的判定) | ✅（附限制说明） |
| AC-04 | 旧根不变、无监听、无外部运行时 | `~/.config/autoos`（2091 文件，约 289MB）复审全程前后聚合哈希一致（`4921b81e…7077`，覆盖 prepare、3 次套件、全部反例）；套件 v04 前后快照相等 3 次；`--home` 指定下默认根零写入（CE-13 `%LOCALAPPDATA%` 重定向实测 `NONE (no writes)`）；受限 PATH 仓外运行 exit 0（CE-14 + 套件 v01_standalone） | ✅ |

### fixture 资源主张的判定

`harness/src/host/fixture.at` 的实现：每个实例准备前 `resources+1`；准备失败时由**失败实例自己** `-1` 并发 `fail:<id>`，其资源从未进入 `started`；宿主只对已启动实例逆序 `-1`；两条路径在进程退出前断言计数归零，非零时 `fixture_resource_leak` 退出 3。**判定：主张真实而非空洞**——"失败者回收自己未交出的资源"在模型中有对应实现，且预退出断言按 Plan §5 要求存在。两点限制如实记录：(1) 计数按构造平衡，任何 profile/环境输入都无法触发退出 3（输入不可达），其灵敏度只能靠源码突变检验——T-04 回执的突变（逆序→正序）被日志顺序断言捕获，资源计数支路本身没有已演示的红控（复审被禁止改实现文件，无法补做）；(2) 资源是计数器模型而非 OS 句柄，符合"fixture"定位。

## 本会话实测命令与计时

机器占用：复审开始时按规程检查 tasklist 并识别到另一 agent 的 pub-006 cargo 构建、plan-1326 A2R 审计及 ace-a2x-worker nextest 联合（各自 PID/命令行已记录），按 test-discipline 以 ≤60s 有界轮询等待，共等待约 6 分钟后进入构建。如实记录：`prepare.py` 启动瞬间仍有 3 个上一轮联合的尾进程（下一轮联合恰在空窗后重启），本次构建与其尾部重叠但成功完成；两次整包套件运行均在他人重度编译负载下进行，单例计时因此失真，已用**稳定空窗下的单例复测**补齐，两次超时尝试按规约保留不删。

| 运行 | 环境占用 | 结果 | 计时 |
|---|---|---|---|
| `python harness/prepare.py`（复审重跑） | 尾部 3 个他方进程 | exit 0，写新 provenance | 墙钟 **58.394s**（T-04 报 55.5s，一致） |
| 套件全量第 1 次 `python -I tests/test_108_native_harness.py -v` | 7–15 个 cargo/rustc/nextest | 13/13 OK | 总 26.097s；v04 **24.664s**（负载下失真），其余 12 例 0.020–0.295s |
| 套件全量第 2 次（同上） | 3–8 个 | 13/13 OK | 总 28.319s；v04 **26.151s**（负载下失真），其余 12 例 0.030–0.428s |
| v04 单例 `-k old_roots`（稳定空窗） | 0 个 | OK | 用例 **2.352s**，墙钟 2.529s |
| 反例探针 24 项（probes，直接调用冻结 exe） | 少量 | 见反例表 | 单次 <1s，合计数秒 |
| 陈旧负控（对副本跑套件 ×3） | 少量 | 13/13 具名失败 | 每轮数秒 |
| 旧根快照独立计时 | 负载下 | 聚合哈希不变 | 0.465s |

新增用例 ≤10s 判定：12 个纯逻辑用例在全部运行中均 ≤0.43s；`test_v04_old_roots_untouched_and_no_listener` 的固有成本为对旧根约 289MB 的全量哈希，稳定空窗单例实测 **2.352s**（T-04 空闲实测 3.256s），达标；两次 24.7s/26.2s 均为已记录的他方负载所致，不构成用例超限。测试体内无可达的构建路径（套件仅读取 provenance、校验哈希、运行已构建二进制及 tasklist/netstat；`prepare.py` 是显式构建阶段，符合规约）。

## 复审自有反例（期望 vs 实际）

折叠自 `D:/autostack/plan-artifacts/plan-108/review/`（临时件，不作为必读物；可复现输入均已内联）。

| ID | 输入/设置 | 期望 | 实际 |
|---|---|---|---|
| CE-01 | profile 顶层 `foo: 1` | exit 2，`unknown_field`，field=foo | 一致 |
| CE-02 | `{ id: "X", requires: [] }`（缺 provider） | exit 2，`unknown_field`，field=provider | 一致 |
| CE-03 | `schema "musk.profile/v1"`（缺冒号） | exit 2，`bad_schema`，field=schema | 一致 |
| CE-04 | 自环 `{ id:"X", requires:["X"] }` | exit 2，`dependency_cycle`，cycle=[X,X] | 一致 |
| CE-05 | profile 整条替换 B 为 `requires:["C"]`（环含内置 C） | exit 2，cycle=[B,C,B]，事件日志不存在 | 一致 |
| CE-06 | overlay 层内两条 B | exit 2 `duplicate_id/id=B`；对照单条 B 跨层替换合法（B source=overlay，`token_env` 不再现） | 一致 |
| CE-07 | `retries: 2, live: true, port: 007` + `//`/`#` 注释 + 尾逗号 + `"a\qb"` + `"中文标签"` | 有效 JSON 输出 | **F-1**：`"port":007` 致 `json.loads` 失败（char 474）；`"a\qb"` 静默解码为 `aqb`（F-4）；中文原样通过 |
| CE-08 | CRLF 行尾 profile | exit 0，正常解析 | 一致 |
| CE-09 | 新增 `X requires Y` 且 X 在 Y 之前 | —— | inspect 显示序 [A,B,C,X,Y] vs `start --once` 事件序 A,B,C,**Y,X**（**F-2** 实测依据；逆序释放正确） |
| CE-10 | profile `requires:["ZZZ"]` | exit 2 `missing_dependency id=B missing=ZZZ`，无日志 | 一致 |
| CE-12 | `MUSK_FIXTURE_KEY=ZZZ` + `requires:["ZZZ"]` | 秘密值按规范"任何输出位置"应被掩蔽 | **F-3**：stderr 诊断 `{"code":"missing_dependency","id":"B","missing":"ZZZ"}` 未掩蔽 |
| CE-13 | 不传 `--home`，重定向 `LOCALAPPDATA` 到空临时目录 | 按 `%LOCALAPPDATA%/AutoMuskNext` 解析、零写入 | 一致（`profile_not_found id=absent-name`，目录未创建） |
| CE-14 | 中文 `--home` 目录 + 裸 profile 名 `u`，`PATH` 仅 System32 | Unicode argv 桥接、正常输出 | 一致（`label:"参数"`） |
| CE-15 | `MUSK_FIXTURE_FAIL=A` | 事件恰 `['fail:A']`，退出 1，stderr 单行 `service_start_failed/id=A` | 一致 |
| 负控-陈旧 | 副本改 `parse.at` / 损坏副本 exe | 13/13 具名准备失败而非通过 | 一致（消息见 AC-01 行） |
| 过度脱敏 | `MUSK_FIXTURE_KEY=A`（与服务 id 同值） | 无泄漏 | **F-5**：无泄漏但 `id:"A"`→`"***"`、`requires:["A"]`→`["***"]`，输出被破坏 |

## 发现

| ID | 严重度 | 违反的判据 | 复现输入 | 期望 / 实际 | 位置 |
|---|---|---|---|---|---|
| F-1 | **S2** | 冻结规范 `docs/specs/modules/harness-host.md` §命令"成功输出走 stdout：inspect-config 恰好一行有效配置 JSON"；§profile 文档"结构错误、未闭合字符串、非法值均为 bad_schema"。前导零裸整数按现行方言被接受（`is_int_token`）又无法按"原拼写保留"输出为合法 JSON，两条承诺必违其一 | `settings: { port: 007 }` | 要么准入拒绝（`bad_schema`），要么输出合法 JSON / 实际 exit 0 且 stdout 含 `"port":007`，`json.loads` 失败（char 474） | `harness/src/profile/parse.at`（`is_int_token`/`scalar`）、`harness/src/profile/json.at`（int 原样拼接） |
| F-2 | S3 | 规范 §有效配置"顺序即激活顺序（依赖序，同层按组合位置）"——实测 display 序与激活序可分歧 | CE-09：`[{X requires Y},{Y}]` | 文档句与实测不符：显示 [A,B,C,X,Y]、激活 [A,B,C,Y,X]。属文档精度修正（激活正确，叙述错误） | `docs/specs/modules/harness-host.md` |
| F-3 | S3 | 规范 §有效配置"这些环境变量的当前值若出现在**任何输出位置**，一律替换为 ***"；stderr 诊断路径未做脱敏（`redact` 仅用于 inspect-config stdout） | `MUSK_FIXTURE_KEY=ZZZ` + `requires:["ZZZ"]` | stderr `missing:"ZZZ"` 未掩蔽。Plan AC-02 的"输出"（有效配置输出）已满足，规范句超出实现。二选一：缩句或补 stderr 脱敏 | `docs/specs/modules/harness-host.md`、`harness/src/main.at` |
| F-4 | S3 | 规范未定义转义与重复键语义；实现静默接受未知转义（`\q`→`q`）、单服务对象/顶层重复键后者胜、字符串内裸控制字符 | CE-07 `"a\qb"`；`{ id:"A", id:"B" }`；`schema` 键重复 | 属"静默接受畸形输入"，需规范决定（拒绝并入 `bad_schema` 或明文 documenting） | `harness/src/profile/parse.at`（`string`、文档/服务循环） |
| F-5 | S3 | 无泄漏（满足 Plan），但子串式脱敏在秘密值为短串时破坏输出 | `MUSK_FIXTURE_KEY=A` | id/requires 中所有 "A" 变 `***`。对 109 的真实秘密（长串）影响小，记录为已知限制 | `harness/src/profile/text.at`（`replace_all`）、`json.at`（`redact`） |
| F-6 | S4 | 非缺陷备注 | —— | ① `run_next(restricted=)` 参数无人使用；② `PLAN108_EVIDENCE` 仅由 `TestNativeHarness.tearDownClass` 写出，单跑 `TestCoexistence` 不落盘；③ 全局选项在子命令之后也被接受（规范展示为"在子命令之前"，实现为超集，无害）；④ rustc 链接非字节可复现（同一源两次构建 exe 哈希不同，生成 Rust 源逐字节相同），provenance 绑定每次运行身份，故 T-04 回执哈希与本轮 `a164de0e…` 并存均合法 | `tests/test_108_native_harness.py`、`harness/prepare.py` |

## 冻结文档增量核对

- 新规范 `docs/specs/modules/harness-host.md`：SD-01/SD-02 覆盖；五个 Plan 固定码逐一实测吻合；相对链接 `../../designs/014-native-harness.md` 与 Design 反向链接 `../specs/modules/harness-host.md` 均可解析。
- **计划五码之外的增量**（`bad_args`、`profile_not_found`、`overlay_not_found`、`fixture_resource_leak`、退出 3/70）：判定为**可接受的本地修正，非契约变更**——`bad_args` 已在 Plan §5 桥接探针段具名（"缺参数应返回 bad_args、退出 2"）；trap→stderr JSON/退出 70 已在 T-01 回执冻结；`fixture_resource_leak`/退出 3 是 Plan §5"进程退出前断言资源计数归零"所要求的具名出口，Plan 未给名，规范补名并如实登记于 Plan §9 回执（"新增诊断码……已写入规范"）。无需 revision。
- Design §3 构建入口段与 `harness/prepare.py` 实际链路一致（`auto rust src/main.at`、`AUTO_ACE_RUST=ace`、9 模块、`rustc --edition 2021 host/main.rs`；正文省略 `-A warnings`，规范与 provenance 均已记录，无碍）。
- 规范自体精度缺陷即 F-2/F-3/F-4，应在修复轮随代码一并订正。
- Plan §5 其余条目均已交付：默认根 `%LOCALAPPDATA%/AutoMuskNext`（CE-13）、`--help` 退出 0、fixture 日志逐行语义、失败时 stderr 单条 JSON、仓外运行与旧根隔离。M1 路线状态行仍为"起草"，与 T-04 回执把它列为 merge 门一致，非缺失。

## 剩余收口门（merge 所有）

1. 修复轮：F-1（代码或规范二选一收口）+ F-2/F-3/F-4 规范订正；修复须回放受影响反例与五码、成功/失败时序，其余证据沿用。
2. Plan §9 增补本终审 `stage: review` 回执与结论链接。
3. rebase 后 `wt-guard.ps1` clean、`--ff-only` 快进合回、worktree 与分支清理、组目录删除。
4. M1 路线状态行更新、归档链接、正式交付报告、scratch（`plan-artifacts/plan-108/review` 等）清理。

## 复核历史

- 本文档为 PLAN-108 首次终审记录；此前无终审轮次。
