# PLAN-108 终审 · 原生 Harness 启动、profile 与服务生命周期

- Plan：[108-native-harness-host](../plans/archived/pre-dsh/108-native-harness-host.md)，`plan_revision: 2`，`status: execution_done`（`updated_at 2026-12-10T22:40+08:00`）
- review_scope：**final**（T-05，owner_stage=review）
- 复审人：独立终审 agent（ZCode CLI 独立复审上下文，非实现会话；实现会话的内部检查不能替代本终审）。限制：不得修改实现文件、不得触碰主检出、不得制造 junction/symlink、不得 push；trap→退出 70 路径仅静态核实未实际触发；T-01 桥接探针（`你好`/21 → `{"text":"你好","value":42}`）按 Plan §9 回执作为复用证据，未在本会话重放（最终产物的 Unicode argv 已另行实测，见 CE-14）。
- worktree：`D:/autostack/.wt/musk-108/auto-musk`，分支 `plan-108-dev`，基线 `ff1c8a4`。第 1 轮 reviewed_commit `a1e63a9`；第 2 轮（修复后）reviewed_commit `2b24dff`。每轮复审全程树干净，实现零改动（各轮自查了 path/branch/HEAD/status）。
- 语义基线：Plan r2 §5–§8；交付规范 `docs/specs/modules/harness-host.md`（SD-01、SD-02）与 Design §3 构建入口段均随 `a1e63a9` 入库。
- 依赖身份（本会话实测）：`auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`，sha256 `ce22a3463e6c1548b47bcd7d37b8c03cfc232857c66f4e3c330478d1f35dcb37`（`D:/autostack/auto-man/target/debug/auto.exe`，`ace-candidate`）；`rustc 1.98.0 (88d9e12ae 2026-08-18)`。与 T-04 回执一致。

## 结论

**第 1 轮（reviewed_commit `a1e63a9`）：needs_fix**。AC-01/03/04 以本会话实测证据成立；AC-02 的五固定拒绝码、整条覆盖、脱敏与零激活均实测成立，但存在 1 个 S2 在契约内缺陷（F-1：解析器接受 `007` 等前导零裸整数并原样输出，stdout 不再是有效 JSON，违反冻结规范的无条件承诺）与 3 个 S3 规范精度缺陷。全部可复现、修复面小；不涉及其它 AC 的证据继续有效。

**当前结论见文末[终审第 4 轮](#终审第-4-轮--修复核验repair-round-3)（reviewed_commit `60d1deb`）：pass**（第 1–3 轮全部发现收口，重复键判据双向成立；merge 仅余显式收口门）。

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

- 2026-12-10 第 1 轮终审（`0a3a2ad`，reviewed_commit `a1e63a9`）：needs_fix，发现 F-1（S2）与 F-2…F-6。
- 2026-12-10 第 2 轮终审（见下节，reviewed_commit `2b24dff`）：needs_fix，遗留 R2-F-A（S2）与 R2-F-B…R2-F-D。
- 2026-12-10 第 3 轮终审（见下节，reviewed_commit `880ddf1`）：needs_fix，R2-F-A/B/C/D 收口，但新键作用域机制引入合法输入误拒（R3-F-A，S2）。
- 2026-12-10 第 4 轮终审（见文末，reviewed_commit `60d1deb`）：pass，R3-F-A 收口，双向判据与全部对照成立，无新发现。

---

# 终审第 2 轮 · 修复核验（repair round 1）

- 范围：修复提交 `2b24dff`（"tighten profile dialect, whole-value secret masking and option order"），针对第 1 轮 F-1…F-6；其余 AC 证据做回归复验。
- worktree/分支不变；**reviewed_commit `2b24dff`**（`0a3a2ad` 复审提交之上仅一个修复提交，树干净，实现零改动）。
- 复审人同第 1 轮（独立终审上下文），限制同前：不改实现、不触碰主检出、无 symlink、不 push；trap→70 仍仅静态核实（`--overlay` 指向目录实测为优雅的 `bad_schema/exit 2`，未触达 trap）。

## 修复逐项核验（第 1 轮 → 本轮实测）

| 项 | 声称 | 本会话实测 | 判定 |
|---|---|---|---|
| F-1 | 前导零/`-0` 记号 `bad_schema`，stdout 恒为合法 JSON | `007`→`bad_schema field=value`，`-00` 同；`0`/`2`/`-3` 等规范整数仍接受；已接受输入的 stdout 均通过 `json.loads`。**但裸 `-0` 仍按整数接受**（raw stdout `{"z":-0}`，合法 JSON）——新规范句"带前导零**或单独 `-0`** 的数字记号…均为 `bad_schema`"与实现不符（R2-F-B） | 部分成立 |
| F-4 | 未知转义、字符串内裸控制字符、三级重复键均为 `bad_schema` | 未知转义 `\q`、`\d` 实测拒绝；套件新增 7 例（含未闭合字符串的裸换行、相邻重复键）全过；合法转义 `\"`、`\\` 实测接受且 JSON 正确回环（`{"q":"a\"b","s":"c\\d"}`）。**但嵌套对象隔开的重复键漏检**（R2-F-A，见下） | 部分成立 |
| F-3 | 诊断 JSON 按 `id`/`field`/`missing`/`cycle` 整值掩蔽 | `MUSK_FIXTURE_KEY=ZZZ` + `token_env` 引用 + `requires:["ZZZ"]` → `"missing":"***"`；`MUSK_FIXTURE_KEY=B` + `MUSK_FIXTURE_FAIL=B` → `{"code":"service_start_failed","id":"***"}`。掩蔽集合取自三层全部 `*_env` 引用（先于 compose 收集） | ✅ |
| F-5 | 整值相等掩蔽，短秘密不再破坏标识符 | 秘密 `A`：套件新例通过；复审复测 id/requires 完好；`note` 值等于秘密 → `"***"`（r2m） | ✅ |
| F-2 | 规范改为"输出序=组合位置序，激活序=依赖序，二者不同" | 与第 1 轮 CE-09 实测（显示 [A,B,C,X,Y] / 激活 A,B,C,Y,X）一致；规范 §准入补句明示差异 | ✅ |
| F-6 | 删 `restricted`；子命令后旗帜拒绝；计时证据恒写 | `inspect-config --home …` → `bad_args field=--home`；`run_next` 无 `restricted`；`TestCoexistence.tearDownClass` 委托使 v04 计时落盘（本轮三份 timings JSON 均含 v04）。**`--help` 在子命令后仍 exit 0**，与新规范句"子命令之后只接受 `start` 的 `--once`"字面不符（R2-F-C） | 基本成立 |

新增合成的（非请求的）核验：settings 键含 `.`/`-`、裸词含 `-`（`abc-def`）均按字符串/键接受（符合"其余词按字符串输出"）；非 ASCII 键名 `标签` → `bad_schema`（边界，规范未承诺，实现以 ASCII 标识符为准）；Unicode 值、CRLF、注释、整条覆盖、五固定码、成功/失败时序（含 `fail:A` 边沿：事件恰 `['fail:A']`）全部复测通过——**未发现已接受输入被新规误拒**（`\/` 转义被拒是新方言明文规定的从严项，非回归）。

## 本轮实测命令与计时

- 占用检查：开工前识别到他人 cargo/rustc（含 1GB rustc），有界轮询等待至空窗；`prepare.py` 与三次套件均在 0–2 个残留进程的低载窗口执行。
- `python harness/prepare.py`：**50.31s**，exit 0（全空闲；T-04 报 55.5s、第 1 轮 58.4s，一致）。产物 `musk-next.exe` sha256 `8a0f5c3f643537563c99fd4fe2ba17ba30a3311f1e4db41925547594ebf07941`（817664 字节），proof `engine=a2r, a2r_dispatches=1, legacy_dispatches=0`，42/44 探针冷链接 `value:42`/`value:44` 且哈希不同。
- 套件 `python -I tests/test_108_native_harness.py -v`（17 例）三次全绿：unittest 总时 **1.301s / 1.210s / 1.130s**（墙钟 1.603/1.396/1.322s），与 work 声称的 1.158/1.218/1.151s 相符。逐例最大 **0.467s**（v04，run1），其余 0.007–0.233s；新 4 例 0.008–0.095s。全部远低于 10s 门。
- 反例探针约 20 项（单次 <1s）；陈旧负控重跑：改副本源 → 17/17 具名失败（`stale preparation (src/profile/parse.at)`），损坏副本 exe → 17/17 失败。
- v04 新元数据快照（目录项 + `st_size`+`st_mtime_ns`，不读内容）：单例 0.32–0.467s。**判定：对 AC-04 的"旧根不变"仍充分**——实测能捕获常规内容改写、新增/删除条目；仅对"同尺寸+同 mtime 恢复"的对抗性改写不敏感（scratch 目录演示，未触碰真实旧根），该威胁不在 musk-next 误写旧根的风险模型内；边界如实记录。work 称内容哈希在负载下 39s/21s，与本轮第 1 轮实测的 24.7/26.2s 负载失真同量级，改元数据摘要是对 10s 门的合理工程取舍。
- 旧根隔离：全程前后聚合哈希一致（`4921b81e…7077`，2091 文件），覆盖 prepare、三次套件、全部反例。

## 本轮发现

| ID | 严重度 | 违反的判据 | 复现输入 | 期望 / 实际 | 位置 |
|---|---|---|---|---|---|
| R2-F-A | **S2** | 修复自带的冻结规范句：`bad_schema`："同一对象内的重复键（含顶层重复）" | ① `schema:…`、非空 `services:[{…}]`、再 `schema:"musk.profile/v1"`（顶层重复）；② `{ id:"X", provider:"p", settings:{a:"1"}, id:"Y" }`（服务字段重复） | 均应 `bad_schema` / 实测均 **exit 0 静默接受**（后者有效 id 变为 "Y"）。根因：`Scanner.reset_keys()` 在解析 `service`/`settings` 嵌套对象时**清空了外层已见键表**，嵌套对象之后出现的重复键不再命中；套件新例的重复键都相邻或在嵌套之前，故全绿未暴露 | `harness/src/profile/parse.at`（`reset_keys`/`unique_key` 调用点） |
| R2-F-B | S3 | 规范："带前导零或单独 `-0` 的数字记号…均为 `bad_schema`" | `settings: { z: -0 }` | 应 `bad_schema` / 实测按规范整数接受，raw 输出 `{"z":-0}`（仍是合法 JSON，F-1 核心承诺未破）。收口二选一：代码补 `-0` 拒绝，或规范删去"`-0`" | `parse.at` `is_int_token`；规范 §profile 文档 |
| R2-F-C | S4 | 规范："子命令之后只接受 `start` 的 `--once`，其余一律 `bad_args`" | `… inspect-config --help` | 字面上应 `bad_args` / 实测 exit 0 打印用法。`--help` 的位置无关处理是保留的可用性例外，规范句需补"（`--help` 除外）"或代码收紧 | `main.at` 参数循环；规范 §命令 |
| R2-F-D | S4 | 规范脱敏句："环境变量当前值按整值相等比对，出现在设置值…中时替换为 `***`" | `MUSK_FIXTURE_KEY=2` + `retries: 2`（int/bool 走原样输出路径，不经 `masked`） | 严格读规范应掩蔽 / 实测 `"retries":2` 原样。极端巧合输入，无泄漏方向风险；可在规范补一句"整值掩蔽适用于字符串值" | `json.at` `effective_json`、规范 §有效配置 |

## 回归复验（第 1 轮已过 AC）

套件 17/17（原 13 例全保留且全过）；复审复放：基线 profile、CRLF、Unicode 值、五码、整条覆盖、`fail:A`/`fail:B` 边沿、成功时序逐行精确、无效图先拒、无残留进程/监听、旧根隔离——全部与第 1 轮结论一致。**AC-01/03/04 无回归；AC-02 除 R2-F-A/B 外无回归。**

## 结论（第 2 轮）

**needs_fix**。第 1 轮 F-1/F-3/F-5/F-6 与 F-2 的规范订正经实测收口；F-4 修复不完整：`reset_keys` 的键表清空使"嵌套对象隔开的重复键"漏检（R2-F-A，S2，违反修复自带的冻结规范句，两个确定性反例）。修复面小（键表按层级保存/恢复或改用每层独立键栈），并建议顺手收口 R2-F-B/C/D 三个规范精度项。其余证据继续有效。

## 剩余收口门（不变）

修复轮（R2-F-A + 建议同轮 R2-F-B/C）→ Plan §9 追加本轮回执 → merge 门（wt-guard、ff-only、M1 状态行、归档链接、报告、worktree/scratch 清理）。

---

# 终审第 3 轮 · 修复核验（repair round 2）

- 范围：修复提交 `880ddf1`（"scope duplicate-key checks per object and align the spec"），针对 R2-F-A…D；对既有 AC 做回归复验。
- worktree/分支不变；**reviewed_commit `880ddf1`**（`db6621f` 之上仅一个修复提交，树干净，实现零改动）。
- 复审人同前两轮；限制同前（不改实现、不触碰主检出、无 symlink、不 push；trap→70 仍仅静态核实）。

## 修复逐项核验（第 2 轮 → 本轮实测）

| 项 | 声称 | 本会话实测 | 判定 |
|---|---|---|---|
| R2-F-A | `push_scope`/`pop_scope` 键作用域：两例重复键改为 `bad_schema`，且不误伤合法输入 | 两例复放均 `bad_schema`（r3a `field=schema`、r3b `field=id`）✅。**但机制换了一类缺陷**：`pop_scope` 只弹标记不裁剪键表，内层键残留于共享 `keys`，外层检查（文档层 `lo=0`、服务层 `lo=服务标记`）会命中残留键，对**合法文档误报重复**（R3-F-A，见下） | 部分成立，引入回归 |
| R2-F-B | 裸 `-0` → `bad_schema` | `-0`→`bad_schema field=value` ✅；边界 `-5`、`0` 仍接受（`{"a":-5,"b":0}`），`-01` 拒绝 ✅ | ✅ |
| R2-F-C | 规范对齐：`--help` 任意位置 exit 0 | 规范改为"子命令之后只接受 `--help` 与 `start` 的 `--once`"；实测 `inspect-config --help`、`--help` 前置均 exit 0 usage，`start --bogus` → `bad_args field=--bogus`。**判定：可接受**——`--help` 位置无关是合理可用性例外，现已明文 | ✅（接受规范对齐） |
| R2-F-D | 规范对齐：掩蔽适用于字符串类型设置值 | 规范加"字符串类型的"；与实测 int 原样输出一致。**判定：可接受**——`*_env` 引用秘密与小整数字面量相撞属构造性输入，"原拼写保留"本就要求 int 原样；如后续要求覆盖，再立任务 | ✅（接受规范对齐） |

## 本轮实测命令与计时

- 占用检查：识别到他人 cargo/rustc（3–6 进程），有界轮询至空窗后开工；prepare 与三次套件均在 0–6 个残留进程的低载窗口执行。
- `python harness/prepare.py`：**72.153s**，exit 0（空闲窗口；work 报 65.0s，同为空闲量级，波动属机器状态）。产物 sha256 `953c90ec64d89f0478a50aa71dc7615aede0761a11fba31f3ba8c2d6cbb99664`（821248 字节，与 work 报告尺寸一致；哈希不同属已知 rustc 非字节可复现，provenance 绑定本次运行身份，源同 `880ddf1`）。proof `engine=a2r, a2r_dispatches=1, legacy_dispatches=0`；42/44 探针冷链接 `value:42`/`value:44`、哈希互异。
- 套件三次全绿 **17/17**：unittest **1.775s / 1.509s / 1.464s**（墙钟 2.011/1.696/1.711s），逐例最大 **0.596s**（v04），新子例并入 `test_v02_malformed_documents_are_refused`（0.061–0.137s）；与 work 报告（17/17，最大 0.759s）一致。全部远低于 10s 门。
- 反例探针约 25 项（单次 <1s）；陈旧负控重跑：改副本源/损坏副本 exe → **17/17 具名失败**；旧根聚合哈希全程不变（`4921b81e…7077`，2091 文件）。

## 本轮发现

| ID | 严重度 | 违反的判据 | 复现输入 | 期望 / 实际 | 位置 |
|---|---|---|---|---|---|
| R3-F-A | **S2** | 合法控制必须保持接受（验收契约基线）；规范 §profile 文档未规定顶层键顺序、settings 键为任意标识符——三类**合法文档被误拒** | ① `services:[{id,provider,settings:{schema:"x"}}] schema:"musk.profile/v1"`（顶层首个 `schema` 在 `services` 之后）；② `{ id:"X", provider:"p", settings:{ requires:"x" }, requires:["A"] }`（服务首个 `requires` 在 settings 之后）；③ `{ provider:"p", settings:{ id:"x" }, id:"X" }`（首个 `id` 在 settings 之后） | 三者均为有效文档，应 exit 0 / 实测均 `bad_schema`（field=schema / requires / id）。根因：`pop_scope` 只弹 `marks` 栈顶，不把 `keys` 裁回标记处，内层键残留，外层 `unique_key` 从 `lo=0`（文档层）或 `lo=服务标记`（服务层）扫到残留键即误判重复。对照证据：无同名冲突的同形文档（r3i）、冲突键先于嵌套对象出现（r3m）均正常接受，证明触发条件即"外层键出现在同名内层键之后" | `harness/src/profile/parse.at`（`pop_scope` 应将 `keys` 裁剪回 `marks` 栈顶长度） |
| R3-备注 | S4 | 非缺陷记录 | —— | ① 二进制哈希随构建变化（已知的 rustc 非字节可复现，provenance 机制覆盖）；② `setting_list` 失败路径早退时未 `pop_scope`，但失败后解析即中止，无后续 `unique_key` 读到悬空标记，无实际影响 | `parse.at` |

## 回归复验

套件 17/17 ×3（含全部前轮用例与三个新子例、`start --bogus`、子命令后 `--help`）；复审复放：成功/失败时序逐行精确（`start:A,B,C,host.ready,stop:C,B,A,host.closed`）、层内重复 `duplicate_id`、overlay 层内重复/跨层替换、`-5/0/-01/007` 数字边界、五码与退出码、陈旧负控、旧根隔离——与第 2 轮结论一致，无回归。**R2-F-A 的两例已真实收口；R3-F-A 是新机制引入的新缺陷，非旧缺口复现。**

## 结论（第 3 轮）

**needs_fix**。R2-F-A/B/C/D 全部收口（C/D 以规范对齐方式收口，本轮判定可接受、无需改码）；但替换键作用域机制时引入 **R3-F-A（S2）：合法文档因残留键被误拒**，违反"合法控制保持接受"的验收基线，三个确定性反例。修复方向明确且极小：`pop_scope` 将 `keys` 裁剪回 `marks` 栈顶（等价于按对象真正的键集合判重）。修复后须回放：R3-F-A 三例、R2-F-A 两例、r3i/r3m/r3k/r3l 对照、陈旧负控；其余证据继续有效。

## 剩余收口门（不变）

修复轮（R3-F-A）→ Plan §9 追加本轮回执 → merge 门：冻结文档差异核验（规范当前文本与行为一致，第 1–3 轮全部发现均已在规范落账；无未决规范偏差）、wt-guard、ff-only、M1 状态行、归档链接、正式交付报告、worktree/scratch 清理。

---

# 终审第 4 轮 · 修复核验（repair round 3）

- 范围：修复提交 `60d1deb`（"truncate the key scope on object exit"），针对 R3-F-A；对既有 AC 做回归复验。连续两次终审失败后的 §9 诊断表已按规约落账（单一不变量"重复键只在该对象内判定，既不漏拒也不误拒"、先前只测单方向的判据缺陷、红→绿对照用例），本轮按诊断双向复验。
- worktree/分支不变；**reviewed_commit `60d1deb`**（`f94f320` 之上仅一个修复提交，树干净，实现零改动）。修复仅触 `parse.at`（`pop_scope` 裁剪）与测试（新增合法对照用例），无规范改动——规范文本自 `880ddf1` 起即为现行契约。
- 复审人同前三轮；限制同前。

## 双向判据复验（R3-F-A 收口判定）

`pop_scope` 现将 `keys` 裁回 `marks` 栈顶，嵌套对象的键不再泄漏进外层判重。22 项探针断言全部通过（`ALL_OK`），两类方向同时成立：

- **接受向（10/10）**：R3-F-A 三例原样复放（顶层 `schema` 在含同名 settings 键的 `services` 之后；服务 `requires`/`id` 在含同名键的 `settings` 之后）全部 exit 0；r3i/r3m/r3k/r3l 对照全过；套件新例 `test_v02_same_key_name_at_different_nesting_levels_is_valid`（4 文档）通过；更深的 **三级同名链**（顶层 `schema` 后置 + 两个服务各自 settings 含 `requires`/`id`/`provider`/`schema` 同名键）接受；兄弟服务同 settings 键、settings 键名 `services` 接受。
- **拒绝向（9/9 + 2 生命周期）**：R2-F-A 两例复放均 `bad_schema`（field=schema / field=id）；`-0` 仍拒；顶层 `schema` 重复且值不同（`services` 之后）→ `bad_schema field=schema`；服务字段重复在 settings **之前**（`id`/`id`）与 settings **之后**（`settings`/`settings`）均拒；层内跨服务重复与 overlay 层内重复 → `duplicate_id`；overlay 跨层整条替换合法（exit 0）。生命周期回归：成功序 `start:A,B,C,host.ready,stop:C,B,A,host.closed` 逐行精确、`fail:B` 退出 1 且 stderr 恰一行、同输入输出逐字节相同。

## 本轮实测命令与计时（占容如实记录）

- 占用检查：自开工起 **连续约 10 分钟、每 55s 有界轮询 10 次，他人 cargo/rustc/nextest 恒为 3–12 个进程**（与 work 侧"等待 30 分钟后放弃"一致）。按 work 交接（本复审运行即权威计时证据、work 已停其后台等待、无同工作树并发构建），在**逐次记录占用的负载窗口**内执行；以下计时均标注当时占用，负载会拉长墙钟但不影响用例结构。
- `python harness/prepare.py`：**90.565s**（起 10 个他人进程；work 负载自测 42.6s；同为构建阶段计时，非用例）。产物 sha256 `059b0ed03bec609af69c775cd5217c24f0def9874a6348d0cced5a74f6d002ba`（822272 字节；与 work 的 `e02dcfa7…` 不同属已知 rustc 非字节可复现，provenance 绑定本次运行身份，源同 `60d1deb`）。proof `engine=a2r, a2r_dispatches=1, legacy_dispatches=0`；42/44 探针冷链接 `value:42`/`value:44`、哈希互异。
- 套件（18 例）三次全绿 **18/18**：unittest **1.476s（4 进程）/ 3.960s（12 进程）/ 3.514s（11 进程）**（墙钟 1.745/4.351/4.162s）。逐例最大 **0.531s**（v04，run1）；重载下 v01_standalone 1.123s、malformed_documents 0.542s（run3）——全部远低于 10s 门。新对照用例 0.052s。
- 反例探针 22 项断言（单次 <1s）；陈旧负控重跑：改副本源/损坏副本 exe → **18/18 具名失败**（`stale preparation (src/profile/parse.at)` / `(build/musk-next.exe)`）；旧根聚合哈希全程不变（`4921b81e…7077`，2091 文件）。

## 本轮发现

无新增缺陷。两条 S4 备注沿袭前轮且不变：二进制哈希随构建变化（provenance 机制覆盖）；`setting_list` 失败路径早退未 `pop_scope`（失败后解析即中止，无实际影响）。

## 回归复验

套件 18/18 ×3（含前四轮全部用例与本轮新对照）；复审复放覆盖第 1–3 轮全部反例方向：五码、五退出码、整条覆盖、秘密掩蔽（设置值与 stderr 诊断）、`--help` 位置无关、子命令后选项拒绝、成功/失败时序、无效图先拒、无残留进程/监听、陈旧检测、旧根隔离——与第 3 轮结论一致，无回归。

## 结论（第 4 轮）

**pass**。R3-F-A 收口且双向判据（合法对照 10 例 + 拒绝对照 9 例）同时成立；第 1–3 轮全部发现（F-1…F-6、R2-F-A…D、R3-F-A）均实测闭合，无新发现、无回归。AC-01–04 以本会话实测证据成立。

### 冻结文档差异（merge 携带）

现行契约 = `docs/specs/modules/harness-host.md`（`880ddf1` 定稿，`60d1deb` 未改）。经四轮复审核对的要点：命令面（`--help` 任意位置 exit 0、子命令后仅 `--once`/`--help`）、profile 方言（前导零与 `-0` 数字记号、未知转义、字符串内控制字符、同对象重复键均 `bad_schema`；`\"`/`\`/`\n`/`\t`/`\r` 合法；键为 ASCII 标识符）、输出序=组合位置序而激活序=依赖序、整值脱敏限字符串设置值与诊断字段、诊断码全集（五固定码 + `bad_args`/`profile_not_found`/`overlay_not_found`/`fixture_resource_leak`，退出 0/1/2/3/70）——均与实测一致，规范与 Design §3 构建入口段、相对链接在第 1 轮已核验且后续未改。merge 门照旧：M1 路线状态行、归档链接、正式交付报告、wt-guard/ff-only、worktree 与 scratch 清理。
