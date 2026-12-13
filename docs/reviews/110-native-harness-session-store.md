# PLAN-110 终审 · 磁盘会话日志、写租约与恢复

- Plan：[110-native-harness-session-store](../plans/archived/pre-dsh/110-native-harness-session-store.md)，`plan_revision: 3`，`status: execution_done`（§9 已载 work 回执、T-01 核实结论与三项在途偏差）
- review_scope：**final**（T-05，owner_stage=review）
- 复审人：独立终审 agent（ZCode CLI 独立上下文，非实现会话；实现会话的内部检查不能替代本终审）。限制：只读实现与规范，不得修改实现/测试/规范/Plan；不触碰主检出；任何位置不得制造 junction/symlink（全程 PowerShell ReparsePoint 扫描为零）；不 push、不 merge、不 rebase；scratch 仅在 `D:/autostack/plan-artifacts/plan-110/review/`，可复现输入均已内联于本文。
- worktree：`D:/autostack/.wt/musk-110/auto-musk`，分支 `plan-110-dev`，基线 `5fc3440`，**reviewed_commit `a9e3b7e615a63b4abeba5625a9504ca3cf6272b3`**（`a9e3b7e` "docs(specs): record the lease-before-content diagnostic precedence"）。`git log 5fc3440..HEAD` 恰 6 个提交（`e435364` 实现、`c29dfce` 套件、`14f9b8b` 规范、`527c8c5`/`111639a` 套件稳健性、`a9e3b7e` 规范注记）；全程树仅含未跟踪 `tests/__pycache__/`，实现零改动。
- 语义基线：Plan r3 §5–§8；交付规范 `docs/specs/modules/harness-session-store.md`（SD-01、SD-02）随 `14f9b8b`/`a9e3b7e` 入库；另触 `harness-run-loop.md`、`harness-host.md`、Design 014 §4、M1 路线行。
- 依赖身份（本会话实测，读自 `harness/build/provenance.json` 并与提交源逐一哈希比对）：`auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`（sha256 `ce22a346…f35dcb37`，`D:/autostack/auto-man/target/debug/auto.exe`）、`rustc 1.98.0 (88d9e12ae 2026-08-18)`、`musk-next.exe` sha256 **`c76b1ed0097b0a6931d2a8bc141561402d907f8a2ffb6a174c480bd4ac73397e`**（1 864 192 字节）——与 work 回执逐字节相同；provenance 声明的 24 个来源与 3 个生成 Rust 文件全部与 `a9e3b7e` 提交树哈希相符（**prepare 未重跑**，按规约复用绑定产物；generation 记录 exit 0、18 modules、A2R 车道）。未修改任何依赖仓（diff 仅 auto-musk 文件）。Python 3.14。

## 结论

**pass**（reviewed_commit `a9e3b7e`）。四条 AC 的验收证据全部以本会话亲手执行成立：`test_110` 4 轮 14/14、`test_109` 21/21、`test_108` 18/18；新增 14 例逐例最慢 **1.054 s**，远低于 10 s 门。自设 22 项区分性反例加 3 项跟随探针全部符合契约与规范，包括三个强杀停点的独立重放（杀前磁盘前缀、外部计数、下一请求确切 tool 消息、恰好一条 `tool/result`、第三进程零追加）、计划文本之外的四个中断状态（B1–B4）、双声明调用配对（B5）、更多下标的同步失败（C1–C3）、读者共存与陈旧运行目录（D1–D3）、大写 CRC/非对象 body/1 MiB 上限/畸形 id（E、big）、外工作区与坏头 `list`（F1–F2）、两种半条尾形（G1–G2）。发现 0 个阻塞性缺陷；6 项 S4 级观察如实登记（见发现表），不改变任何契约结论。work 申报的罕见抖动（停点子进程提前以 1 退出）经本会话 50 轮 StopPoints 专用循环（150 次停车执行）**未再复现**，作为未复现观察保留而非解决。

## AC → 证据对照

| AC | 判据 | 实测证据（除注明复用外均为本轮亲手执行；用例名后为断言实质，非仅名字） | 结果 |
|---|---|---|---|
| AC-01 | 新进程从已提交磁盘事实重建请求；会话独立 | `test_v01_resume…`（0.5–0.7 s/轮）：进程 B 的**捕获第 1 请求** `messages` 逐字段等于 turn 1 已结算历史（含最终 assistant `完成`）+ 新输入；B 追加 seq 14.. 连续、turn=2 起、终态 completed；全程日志 CRC 逐帧独立复算有效、seq 1..(13+N) 无缝；s2 独立编号且 **s1 日志 sha256 前后相等**；`list` 恰 `["s1","s2"]`。复审 CE-A（after-effect 全链重放）第三次请求历史同样精确 | ✅ |
| AC-02 | 只读与可写恢复对合法/未知格式/损坏/半条记录各得其所 | 5 个 Corruption 例（0.24–1.05 s）：`inspect` 与 `run --session` 两入口对 header `format:2`、信封 `v:2`、错 CRC、可解析但错误 JSON、序号断点分别给 `session_bad_version`/`session_bad_frame`/`session_bad_seq` exit 1，且**两入口前后文件 sha256 相等**（拒绝不改字节）；半条尾例断言 `inspect` 返回合法前缀 seq 1..12、字节不变，写恢复先截尾、追加 `turn/end{failed,interrupted,requests:2,dispatches:1}` 再开 turn 2；`test_v05_list…`：`list` 只读头部（`session/last_read` = 头行字节数 +1）、后续行破坏仍列名而 `inspect` 报 `session_bad_frame`。复审新增：大写 CRC、CRC 正确但 body 非对象、坏头部不列名（F1/F2/E1/E2/big） | ✅ |
| AC-03 | 单写者、工作区绑定、坏写在真实子进程证据中成立 | `test_v03_busy…`：写者停车时 `run` 与 `inspect` 双双 `session_busy`（exit 1、`id=s1`、stdout 空），忙读者**零额外模型请求**（服务端请求数不变），`list` 在写者活动期可读头部；杀掉持有者后新写者接管同一日志（恢复 `tool_outcome_unknown` + interrupted 收口 + 新 turn）；外工作区续跑得 `session_workspace_mismatch`（写者退出后，与 §9 偏差一致）。`test_v03_sync_failure…`：`MUSK_TEST_FAIL_SYNC=4/6` 两下标 exit 1、stderr 恰 `{"code":"session_sync_failed","id":…}`、已确认事件止于失败前缀、**无下一请求/分派**（效果计数 0）。复审新增：读-读共存 24 例零 busy（D1）、陈旧运行目录请求不重发（D2）、写-写 busy + 杀后释放（D3）、同步失败第 6/7 下标与第二 turn 中段（C1–C3） | ✅ |
| AC-04 | 三个强杀停点恢复；计数 0/1/1；恢复不增次数；重复恢复唯一结果 | `StopPoints` 3 例（0.48–0.60 s/轮）：握手 `{"point","count","last_seq","pid"}` 逐字段断言（before-dispatch 0/6、after-effect 1/6、after-result-sync 1/7）；**磁盘前缀行数 = last_seq**（复审 A 例在杀前读取）；恢复进程续跑请求的 tool 消息逐字段等于 `{"role":"tool","tool_call_id":"call-1","content":…}`（unknown/unknown/M1-A）；恢复事件序号从 last_seq+1 起、载荷精确（含 turn/end `requests:1,dispatches:1`）；第三进程接管后旧 call 的 `tool/result` 恰 1 条、interrupted step/end 恰 1 条、外部计数不变。复审 A 例（after-effect 独立重放）加验杀前磁盘尾帧恰为 `tool/call`、第三请求历史同样唯一 | ✅ |

## 本会话实测命令与计时（占用如实记录）

机器占用：全程有他方任务（plan-1327 auto-lang 复审的 cargo/rustc 批次 + ag-042 verify-release.py，进程 5–8 个，CPU 31–74% 波动），与 work 侧运行条件同类；本轮为定向模块运行（无构建、无 re-prepare），负载不改变任何结论，逐例计时在最慢档如实呈现。

| 运行 | 结果 | 计时 |
|---|---|---|
| `python tests/test_110_session_store.py` 第 1 轮（-v，含逐例计时表） | **14/14 OK** | 总 **6.996 s**；最慢 `test_v02_bad_complete_lines` **1.054 s**，次 `test_v01_resume…` 0.693 s，其余 ≤0.7 s |
| 第 2 轮 | **14/14 OK** | 总 6.873 s |
| 第 3 轮 | **14/14 OK** | 总 7.698 s |
| 第 4 轮 | **14/14 OK** | 总 7.498 s |
| `python tests/test_109_agent_loop.py`（同一产物回归，两轮） | **21/21 OK** ×2 | 21.789 s 与另一次（负载略高于 work 回执的 18.958 s，同量级） |
| `python tests/test_108_native_harness.py`（同一产物回归） | **18/18 OK** | 2.757 s |
| 复审反例 `ce_110.py`（20 例）+ `ce_110_extra.py`（2 例）+ `ce_110_big.py`（1 例） | 见反例表 | 单例 0.013–1.072 s |
| StopPoints 抖动循环 ×50（每轮 3 个停车用例） | **50/50 OK，0 复现** | 每轮 1.33–1.92 s，合计约 95 s |

新增 14 例的 ≤10 s 判定：四轮逐例全部 ≤1.054 s（work 回执最慢 1.170 s，同量级），无一次超限；套件只消费 provenance 绑定产物（每轮重验哈希）与版本化 fixture，无可达构建路径。work 申报的 prepare 72.8 s 为构建阶段成本，本轮未重跑（24+3 文件哈希复核全部相符）。

## 复审自有反例（期望 vs 实际）

| ID | 输入/设置 | 期望（据 Plan §5/规范） | 实际 |
|---|---|---|---|
| CE-A | after-effect 全链独立重放：杀前读磁盘（前缀恰 header+6 行、尾帧 `tool/call`、计数 1）→ 杀 → B 续跑 → C 再续跑 | 杀前判据、下一请求 tool 消息、唯一 `tool/result`、第三进程零追加 | **一致**（含 pid>0、C 的历史 tool 消息唯一且为 unknown） |
| B1 | 手工日志止于 `turn/start,user/message`（=「turn/start 后、首个 step/start 前」强杀态） | 恢复只补 `turn/end{failed,interrupted,requests:0,dispatches:0}`（无 step/end），新输入开 turn 2 | **一致** |
| B2 | 止于 `+step/start` | 补 `step/end{failed,interrupted}` + `turn/end{…requests:0}` | **一致** |
| B3 | 止于 `+request/prepared` | 同上但 requests=1 | **一致** |
| B4 | 止于 `+assistant/message`（声明 call-1，`tool/call` 未提交） | 恢复补 `tool_result{tool_not_dispatched}` + step/end + turn/end{dispatches:0}，效果文件不变 | **一致** |
| B5 | 一条 assistant 声明 **两个** 调用：call-1 已分派+已结算，call-2 无意图 | 每个声明调用恰一条 tool 消息：call-1 沿用 `M1-A`、call-2 补 `tool_not_dispatched`；call-1 效果文件不变；下一请求逐字段核对此形状 | **一致**（turn 2 由脚本回放的自身 call-1 另计，互不混淆） |
| C1 | `MUSK_TEST_FAIL_SYNC=6`（`tool/call` 写入未同步，未分派） | exit 1、已确认止于 assistant/message、**未确认完整行在盘**（7 行）、计数 0；续跑配对 unknown、计数仍 0 | **一致** |
| C2 | `MUSK_TEST_FAIL_SYNC=7`（效果已发生，`tool/result` 写入未同步） | 计数 1、盘 8 行；续跑以盘上已结算结果为准（恢复只补 step/end+turn/end，无第二条 result），计数不变 | **一致** |
| C3 | 第二 turn 中段同步失败（`FAIL_SYNC=2`） | 本进程 0 请求、盘 16 行（含未确认 user/message）；再续跑把 turn 2 以 interrupted 收口（requests=0）、重试输入开 turn 3 | **一致** |
| D1 | 12 对并发 `inspect`（24 进程） | 共享租约：读者互不排斥，0 次 `session_busy` | **一致** |
| D2 | 复用运行目录，预置 `session/open-stale.req` + `.body` | 启动清空 `session/`，陈旧请求永不重发、永不回答 | **一致** |
| D3 | 写者停车时第二写者 → 杀 → 第三写者接管 | busy；杀后新写者接管同一日志且日志有效 | **一致** |
| E1 | 首帧事件 CRC 十六进制改大写（字节值不变） | 八位小写十六进制约定 → 拒 | **一致**：`session_bad_frame`，inspect/resume 双入口字节不变 |
| E2 | CRC 正确但 body = `[1,2,3]`（非对象） | 缺失必需成员 → 拒 | **一致**：`session_bad_frame` |
| E3 | `"seq":"4"`、header `"format":"1"`（数字写成字符串，手工构造） | 契约未规定；观察记录 | **观察 O-1**：`inspect` 接受并返回（退出 0）；`run --session` 续跑拒绝 `session_bad_seq`——两入口对该非契约形状分类不同（均不改字节）。见发现表 |
| E4 | `--session ..` | 字符集拒绝 `bad_args` exit 2 | **一致**（`field=--session`） |
| F1 | 外工作区建会话后本工作区 `list`/`inspect` | 不进列表；inspect 报 `session_workspace_mismatch` | **一致** |
| F2 | 首帧整体换成他人 id 的有效帧（头部损坏） | 不列名；inspect 报 `session_bad_frame` | **一致** |
| G1 | 净尾日志 + **行中截断** 的半帧尾（非仅缺换行） | inspect 返回合法前缀不改字节；写恢复截去后按净尾继续（无恢复事件，新 turn 2） | **一致** |
| G2 | 净尾日志 + 完整行仅缺末尾换行 | 同上 | **一致** |
| big | 追加一条 >1 MiB 的完整帧 | §5 上限直接拒 | **一致**：inspect/resume 均 `session_bad_frame`，字节不变（已提交套件未覆盖此条，见发现表 F-4） |
| X1 | seq 字符串形状的续跑分类 | 观察 | `session_bad_seq` exit 1（与 O-1 并录） |
| X2 | 停车进程的 watcher 存活期注入 `bogus.req`（完整行）、`noeol.req`（无换行）、非 UTF-8 `.req` | 畸形请求不得楔住 watcher（含 109 的 HTTP/取消服务） | **观察 O-2**：`bogus.ack`=`err session_bad_request`（即答即标记）；无换行与非 UTF-8 请求永不回答但仅每轮空转重试，不阻塞其他请求；后续进程正常。见发现表 |

## 发现

| ID | 严重度 | 违反的判据 | 复现输入 | 期望 / 实际 | 位置 |
|---|---|---|---|---|---|
| F-1 | S4（非阻塞） | 无违反；分类精度观察 | `inspect` 对 `"seq":"4"`/`"format":"1"` 退出 0 并打印（X/E3 实测），同一日志 `run --session` 拒 `session_bad_seq` | 读侧比写侧契约更宽：服务端 `text_of` 同时接受数字与字符串（`session_service.rs` `read_frames`/`check_header`），Auto 驱动 `load_events` 用 `member_int` 只收数字。两入口对该非契约形状分类不同。不可由本仓写者产生（写侧恒为数字），字节不受影响 | `harness/host/session_service.rs:680,684,709`；最小跟进：收紧 `text_of` 为数值专用或规范补一句「读侧容差」，随 111 集成前顺手落账即可 |
| F-2 | S4 | 无违反；真实 I/O 错误的角落态（代码走查，不可达注入） | create 时头部 `write_all` 半途失败（仅真实磁盘错误可触发） | 期望：无承诺 / 实际：残留空或半行 `journal.jsonl`——之后 create 恒 `session_exists`、resume 恒 `session_bad_frame`（截尾后空日志 `first` 仍真），会话永久不可用且诊断不改字节。契约只承诺「头部发布后才确认创建」，不覆盖撕裂头部 | `harness/host/session_service.rs:427-435` 与 `read_frames` 空日志分支；最小跟进：create 写失败时删除 `create_new` 产生的残留文件（持锁期间），或列入已知限制 |
| F-3 | S4 | 无违反；伸缩性备忘 | 超长会话：`served` 请求表每轮全量线性扫描（watcher 1 ms 轮询）；`open` 把整本日志 `read_to_end` 进内存且**日志总长无上限**（仅单行 1 MiB） | 期望：无承诺（规范已知限制已写「按序处理、与 HTTP 同一 watcher 线程」）/ 实际：万级事件会话尾段轮询扫描与整读成本上升，并暂缓同线程的 HTTP 分片服务 | `harness/host/io_service.rs:556-599`、`session_service.rs:637-651`；建议在 111 引入真实工具负载前评估（索引 `served`、日志分块读或总量上限） |
| F-4 | S4 | 规范「单行上限 1 MiB，超限直接拒」无验收用例 | 本复审 big 例：>1 MiB 完整帧 → inspect/resume 双 `session_bad_frame`、字节不变 | 缺口已由复审证据补位（本轮亲手执行）；已提交套件未固化此例。另：写侧拒绝码 `session_line_too_long` 与服务内 `session_bad_id`/`session_not_open`/`session_bad_request` 未列入规范退出码清单（经驱动均不可达，防御性） | `tests/test_110_session_store.py`、`harness-session-store.md` §命令与退出码；最小跟进：work 顺手把 big 例形状固化进 V-02（可选），规范补防御码清单或注明不可达 |
| F-5 | S4（未复现观察，与 work §9 同项） | —— | 停点用例子进程在停车前以退出码 1 结束（stderr 空）：work 约 30 次中 2 次 | 本会话 **StopPoints 专用循环 50 轮（150 次停车执行）+ 7 次全量套件 + 反例重放，共 ≈170+ 次停车执行 0 复现**；`parked()` 的早退防护（`111639a`）与 stdout/stderr 诊断（`527c8c5`）在位。机制仍未定位——如实保留为未复现观察，不判解决 | `tests/test_110_session_store.py` `wait_handshake`；若再现，首查子进程 stdout 诊断与 `session/` 应答时序 |
| 备注 | S4 | 非缺陷记录 | —— | ① `stop` 停车线程发布握手后永久睡眠、不 join——设计如此（进程被测试强杀），非测试路径不可达；② `MUSK_TEST_FAIL_SYNC` 计数在 `write_all` 成功后才递增，真实写错误会使注入下标偏移——仅验收钩子，无契约影响；③ `disk_park` 无超时出口（驱动侧 `while waited < 2e9`）——依赖测试强杀，与 ① 同类；④ 非法 UTF-8 `.req` 永不回答（`read_to_string` 失败按"无换行"重试）——无泄漏、不楔住（X2 实测），1 ms 空转成本可忽略；⑤ `list` 的 `last_read` 记账按逻辑头行字节计（OS 实读 4 KiB 页粒度）——规范已知限制已如实写明 | `session_service.rs`、`disk.at` |

## 冻结文档增量核对

- 新规范 `harness-session-store.md`（SD-01/SD-02）：会话 id 规则与退出 2 字段、工作区=规范化 cwd（`\\?\` 前缀，头部实测相符）、帧格式与 CRC-32C（§5 示例行 `7b214188` 经套件独立实现与复审手工帧双向复核）、1 MiB 上限、四种拒绝码 + 头部 id 不符映射 `session_bad_frame`、租约语义（稳定 `journal.lock`、写独占/读共享、杀进程即释放、**租约先于内容检查**）、追加顺序与 `session_sync_failed` 闩锁（无 `turn/end`、退出 1、恰好一行 stderr——C1/C3 与套件实测一致）、尾部规则（读不改字节/写者截尾——G1/G2 实测）、`inspect`/`list` 分工与 `last_read` 记账、恢复四步与幂等（B1–B5 实测逐条吻合，含「配对按 turn/step/call_id」「turn 号 = 最后 turn + 1」）、三停点表（握手/恢复判据逐字段实测）、命令与退出码——**逐条与实测一致**。
- Plan §9 五项偏差均已落进规范正文且与本轮实测一致：创建/续跑分离（`--new-session` 缺 `--session` 为 `bad_args`，套件 V-00）、工作区=规范化 cwd（F1）、租约先于内容检查（套件 busy 与 workspace 次序）、同步失败后无 `turn/end`（C1/C3）、`inspect` 打印事件信封（V-05）。**无未经批准的契约变更**；`session_line_too_long` 等防御码未列清单见 F-4。
- 交叉引用：`harness-run-loop.md`/`harness-host.md` 的命令行、`inspect`/`list` 无 profile、退出码增补与 `main.at`/`run.at` 实际一致；Design 014 §4 增补的「实现锚点」段与 T-01 落点（Rust 承载锁/同步/CRC/计数/握手，Auto 承载记录/恢复/停点，运行目录文件接缝）与代码分工一致；M1 路线行更新为「已交付 PLAN-110」指向 `../plans/archived/110-…`——该归档路径只在 merge 归档后存在，属 merge 门内的可接受前瞻链接（108/109 先例）。
- 内存存储（默认路径）未动：`test_109` 21/21、`test_108` 18/18 同产物回归通过；`turn.at` 对 `s.disk=false` 保持 109 的进程内 `execute`。

## 剩余收口门（merge 所有）

1. Plan §9 增补本终审 `stage: review` 回执与本文链接（由调度者在主检出办理；本复审按授权不触碰 Plan）。
2. rebase 后 `wt-guard.ps1` clean、`--ff-only` 快进合回、worktree 与分支清理、组目录删除。
3. M1 路线归档路径落地（`docs/plans/archived/110-…`）、正式交付报告、scratch（`plan-artifacts/plan-110/review`）清理。
4. 向 PLAN-111 交接：有效 v1 样本、恢复用例与日志负控已在套件与本文固化；F-3 的 watcher 伸缩性备忘建议随 111 的真实工具负载评估。

## 复审身份与 limits

独立终审 agent（ZCode CLI，GLM 承载的独立上下文；与实现会话无共享状态）。**未复核/复用项**：T-01 的 Windows 租约探针（独占/共享互斥矩阵、强杀释放、显式解锁）按 §9 回执复用——本轮以 D1（24 读者零 busy）、D3（写-写互斥与杀后接管）与套件 busy 用例在真实 CLI 进程级覆盖了同一不变量的行为面；断电耐久按规范明文属发布平台另项验证；create 撕裂头为代码走查结论（F-2，无注入钩子可达）；1 MiB 写侧 `session_line_too_long` 为代码路径结论（驱动不可达）。除上述外，本文全部证据为本会话亲手执行，反例输入可按文中描述逐字复现（scratch 中的 `ce_110*.py` 为其可执行形式，merge 时随 scratch 一并清理）。
