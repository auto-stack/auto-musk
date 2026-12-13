# PLAN-109 终审 · 流式模型与 Agent 循环

- Plan：[109-native-harness-agent-loop](../plans/archived/pre-dsh/109-native-harness-agent-loop.md)，`plan_revision: 3`，`status: execution_done`（r3 已在主检出以 `87a8209` "docs(plan): record PLAN-109 work completion" 落账）
- review_scope：**final**（T-05，owner_stage=review）
- 复审人：独立终审 agent（ZCode CLI 独立上下文，非实现会话；实现会话的内部检查不能替代本终审）。限制：只读实现与规范，不得修改实现/测试/规范/Plan；不触碰主检出；任何位置不得制造 junction/symlink（全程已核验 worktree 无 ReparsePoint）；不 push、不 merge、不 rebase。未复核项如实列于[文末](#limits)。临时复放件在 `D:/autostack/plan-artifacts/plan-109/review/`（scratch，可复现输入均已内联于本文）。
- worktree：`D:/autostack/.wt/musk-109/auto-musk`，分支 `plan-109-dev`，基线 `ef47c0e`，**reviewed_commit `24e85a5bf6fb88e60640142d0a8a225837f3684c`**（`24e85a5` "feat(harness): add the agent turn loop and streaming model providers (PLAN-109)"）。`git log ef47c0e..HEAD` 恰一个实现提交；全程树仅含未跟踪的 `tests/__pycache__/`（历次运行 PY 缓存，非实现改动），实现零改动。
- 语义基线：Plan r3 §5–§8；交付规范 `docs/specs/modules/harness-run-loop.md`（SD-01、SD-02）随 `24e85a5` 入库；另触 `harness-host.md`（run 命令与四个新注册提供者）、Design 014 §3（平台接缝段）、M1 路线行。
- 依赖身份（本会话实测，读自 `harness/build/provenance.json` 并与提交源逐一哈希比对）：`auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`（sha256 `ce22a346…f35dcb37`，`D:/autostack/auto-man/target/debug/auto.exe`）、`rustc 1.98.0 (88d9e12ae 2026-08-18)`、`musk-next.exe` sha256 **`4228236170a78cb183d38fe3fb25f0d594755e496f212e99643ff5465ad9ba83`**（1 511 424 字节）——与 work 回执逐字节相同，A2R proof `engine=a2r, a2r_dispatches=1, legacy_dispatches=0`（17 modules）。未修改任何依赖仓。Python 3.14（`C:\Python314`）。

## 结论

**needs_fix**（reviewed_commit `24e85a5`；**当前结论见文末[修复轮 2 复审](#修复轮-2-复审repair-round-2末轮)（reviewed_commit `f95eadd`）：pass——F-1 系以字节精确判据收口，仅余非阻塞 standing limits**）。四条 AC 的验收证据全部以本会话亲手执行成立（AC-01–04 详见表），20 个新增用例 4 轮全绿、逐例最慢 4.719 s，T-05 规定的三项复放（完整参数无 DONE 负控、经控制入口的真实取消、第二请求重建）全部独立复验通过，自设的 10 项区分性反例中 8 项符合契约。但存在 **1 个 S2 契约内缺陷（F-1：宿主 I/O 服务的 chunked 解码按单次 socket 读独立解析，任何跨读边界的 chunked 块自第二读起整段丢字节，30 057 字节合法流只送达 3 937 字节，终态误报 `stream_truncated`）**，规范明文声称支持 "identity 与 chunked"，已提交的 chunked 用例因分块与读边界恰好对齐而未暴露；另有 1 个 S3 规范精度缺口（F-2：`[DONE]` 之后的数据帧被静默忽略，而规范 `bad_stream_frame` 条件字面含 "finish 之后还有数据帧"）与 1 个 S4 用法边界（F-3：`--max-steps ""` 被当作未提供）。修复面小且局部（`io_service.rs` 的 body 缓冲跨读保持），不影响本会话已取得的其余证据；修复轮须回放 CE-F 与现有 chunked/identity 对照。

## AC → 证据对照

| AC | 判据 | 实测证据（本会话亲手执行，4 轮套件 + 独立反例；除注明复用外均为本轮运行） | 结果 |
|---|---|---|---|
| AC-01 | 同一模型契约切换脚本化与真实 HTTP/SSE | `test_v01_same_contract_script_and_http`（0.180/0.175 s）：同一产物、两个 profile，已提交事实逐条相等（仅去 `provider` 字段比较），终态、最终文本 `完成`、requests=2/dispatches=1 相等；服务端恰收到 HTTP profile 的 2 个请求（脚本化不经传输） | ✅ |
| AC-02 | 第二请求从已结算历史重建；协议与 CLI 事件相符 | `test_v02_lf_fixture_second_request_and_event_order`（0.123/0.159 s）：13 条已提交事件顺序恰为 §5 序列、seq 1..13 无空洞；第 7 条 `tool/result` 逐字段等于 §5 样例；服务端实际收到的第 2 请求体 `messages` 与 §5 样例数组语义相等（user/assistant(content:null,tool_calls)/tool 三条），且 `json.loads(request/prepared.data.request)` 与服务端收到的请求体相等（已提交事实=实际发出）；`history_seq` 3/9 正确；实时 `assistant/delta` 3 条全部 `seq:null` 不入会话。`…_crlf_byte_splits…`（0.283/0.283 s）：CRLF、中文字节内、CR/LF 之间、参数片边界拆分 + 注释行 + chunked 传输下同样成立。`…_multi_data_lines…`：连续 `data:` 行拼接、单独 CR 为数据 | ✅ |
| AC-03 | 负控可区分终态、无重复分派 | `Negative` 12 例 ×4 轮全过：空白输入（3 种）exit 2/stdout 空/0 请求；冲突分片 `bad_stream_frame`（同身份重复片为受控对照，exit 0）；跨 index 重复 ID `duplicate_tool_call_id`；坏参数 `bad_tool_args`（含拼接非法 JSON 与 schema 不符两态，后者 assistant 已提交、0 分派）；完整参数无 DONE `stream_truncated`（0 分派，含缺尾空行变体）；`unsupported_finish_reason`；DONE 无 finish `stream_truncated`；拒连 `connect_failed`；503/401 `http_error`；12 种非法帧逐一 `bad_stream_frame`；finish 后数据帧 `bad_stream_frame`；非法 UTF-8 非替换文本；三档 `output_limit`（单帧/参数/256 KiB 累计）与界限下对照；`step_limit`（CLI 与 profile 两入口，服务端恰 1 请求）；`script_exhausted`/`script_unreadable`；无 tools 服务 `unknown_tool`。每例断言 exit 码、`turn/end` outcome/code、requests/dispatches、step/end 载荷、assistant/tool_call 提交计数、stderr 空、seq 无空洞 | ✅ |
| AC-04 | 进行中请求可取消回收；已提交与实时边界 | `test_v04_cancel_releases_the_stream`（0.113/0.101/0.110 s）：**外部**控制入口 `<run>/ctl/cancel`（由测试进程写入，非 fixture 回调）；写入口后 <2 s 内 exit 130、`turn/end` cancelled（requests=1、dispatches=0）、对端连接释放 <2 s（服务端 MSG_PEEK 观测 EOF）；迟到帧（释放后服务端仍发出的 stop+[DONE]）零提交，已提交恰为 `turn/start,user/message,step/start,request/prepared,step/end,turn/end`；无后续请求。复审补充 CE-C：取消先于首个 step → exit 130、恰 3 条已提交（`turn/start,user/message,turn/end`）、0 请求 0 分派 | ✅ |

## 本会话实测命令与计时

机器占用：开工时识别到另一 agent 的 2×cargo + cargo-nextest + 2×rustc（7 进程，CPU 28%），按 test-discipline 以 55 s 有界轮询等待，约 4 分钟后计数归零再开工；以下计时均为空窗。**`harness/prepare.py` 未重跑**：`harness/build/` 在且新鲜（本会话逐一重算 24 个来源哈希与 provenance 全部相符，hex 双胞胎自查一致，exe 哈希与 work 回执逐字节相同），套件每个用例的 provenance 绑定检查在每次运行时重验——本会话全部测试消费的就是 work 申报的那个产物。

| 运行 | 结果 | 计时 |
|---|---|---|
| `python tests/test_109_agent_loop.py` 第 1 轮（-v，含逐例计时表） | **20/20 OK** | 总 **18.550s**；最慢 `test_v03_output_limit_text_under_the_limit` **4.719s**，次 `…assistant_text` 4.060s、`…unsupported_finish_reason` 2.529s、`…single_frame_and_arguments` 2.446s、`…under_the_frame_limit` 1.816s，其余 ≤0.798s |
| 第 2 轮 | **20/20 OK** | 逐例全过（最慢档 ≤2s 量级，表尾条目 0.064–0.191s） |
| 第 3 轮 | **20/20 OK** | 总 **17.590s**；最慢 4.407s |
| 第 4 轮 | **20/20 OK** | 最慢 `…assistant_text` **4.287s**、`…text_under_the_limit` 2.843s、`…single_frame_and_arguments` 2.745s、`…unsupported_finish_reason` 2.498s、`…under_the_frame_limit` 1.552s |
| `python tests/test_108_native_harness.py -v`（同一产物回归） | **18/18 OK** | 总 **1.428s** |
| 复审反例 CE-A…CE-J（`plan-artifacts/plan-109/review/ce_109.py`） | 见下表 | 单例 0.009–0.100s |

新增 20 个用例的 ≤10 s 判定：四轮全部 ≤4.719s，无一次超限，与 work 回执（最慢 4.106s）同量级。测试体内无可达构建路径：套件只读 provenance/fixture、重算哈希、运行已构建二进制与自建 loopback fixture；work 侧 4 次判据灵敏度负控（改源不重准备 → 具名 preparation failure 等）为复用证据，本轮未重做（与本轮 AC 结论无依赖）。

## 复审自有反例（期望 vs 实际）

| ID | 输入/设置 | 期望（据冻结规范） | 实际 |
|---|---|---|---|
| CE-A | `finish_reason:"stop"` 与完整 `tool_calls` 同流（args 合法、后随 `[DONE]`） | `bad_stream_frame`、0 分派 | **一致**：exit 1，`bad_stream_frame`，requests=1/dispatches=0 |
| CE-B | 合法 stop 流 + `[DONE]` **之后**再发一帧数据 | 规范字面：finish 之后还有数据帧 → `bad_stream_frame` | **F-2**：exit 0 completed，[DONE] 后的字节被静默忽略（代码注释明示 "[DONE] 后字节不属于流"） |
| CE-C | 运行前预置 `<run>/ctl/cancel`（取消先于首个 step；兼测复用目录残留 cancel） | exit 130、turn 已打开必有 `turn/end`、0 请求 | **一致**：exit 130，恰 `turn/start,user/message,turn/end`（无 step/end——无已打开 step），requests=0/dispatches=0 |
| CE-E | 复用 `MUSK_NEXT_RUN_DIR`，预置 `http/stale-1.req`（指向本会话 fixture）+ `.body` | 启动清空 `http/`，残留请求不重发 | **一致**：exit 0 正常完成，服务端恰收到本次运行的 1 个请求 |
| CE-F | chunked 单块 30 057 字节（≈30 KiB SSE 事件，远小于 64 KiB 事件上限） | 按 §已知限制 "identity 与 chunked" 应正常完成 | **F-1**：exit 1 `stream_truncated`；运行目录仅发布 31 个 chunk 共 **3 937 字节**（首读残余），其余 **26 120 字节**丢失，终因 eof 误报截断 |
| CE-G | `--max-steps 08`（前导零） | `bad_args field=--max-steps`、exit 2、0 请求 | **一致** |
| CE-H | `--max-steps ""`（空串 argv） | 按规范字面非 "无前导零正十进制整数" → `bad_args` | **F-3**：当作未提供，缺省 8，exit 0 正常完成 |
| CE-I | `run <prompt> surplus`（多余位置参数） | `bad_args`、exit 2 | **一致**（`field=surplus`） |
| CE-J | `url: http://10.9.9.9:1/…`（非 loopback） | `bad_url`、exit 1、0 分派、不外连 | **一致**：连接前拒绝，服务端 0 请求（loopback 强制实测成立） |
| 结构核验 | cancel 落在 `tool/call` 提交与分派之间；`index:-1`；超 63 的 index | 已提交 tool/call 必得结果；负/越界 index 为非法帧 | 构造性核验：`turn.at` 在 `commit("tool/call")` 与 `execute` 之间无取消轮询（下一边界是循环顶），承诺由代码构造保证；probe 工具瞬时返回，外部无法确定性地落入该窗口（如实登记，未做不稳定竞速）。`wire.at` 对负数与 >63 的 index 返回 false → `bad_stream_frame`（未单独运行时复放） |

## 发现

| ID | 严重度 | 违反的判据 | 复现输入 | 期望 / 实际 | 位置 |
|---|---|---|---|---|---|
| F-1 | **S2（blocking）** | `harness-run-loop.md` 明文 "只有 loopback HTTP/1.1（**identity 与 chunked**）"，且事件上限允许至 64 KiB 的合法事件；传输契约承诺把每次 socket 读取的完整字节发布给协议层 | CE-F：chunked 响应单个块 30 057 字节 | 应完整流式并正常完成 / 实测仅发布首读残余 3 937 字节，其余 26 120 字节丢弃，`[DONE]`/终止块永不解析，终态误报 `stream_truncated`（exit 1） | `harness/host/io_service.rs:311-319`（`ChunkDecoder::push` 对每次读取的 piece 独立 `dechunk`，不保留跨读状态）与 `:253-295`（serve_stream 循环逐读覆盖 `pending`）。已提交的 chunked 用例（`test_v02_crlf…`）分块均 ≤150 字节且带 20 ms 间隔、与 16 KiB 读边界对齐，故未暴露；块一旦大于首读窗口必然复现。最小跟进：serve_stream 维护跨读持久 body 缓冲（未完成块尾与 size 行跨读保留），修复后回放 CE-F、现有 CRLF/chunked 用例与 identity 大块对照，其余证据沿用 |
| F-2 | S3 | 规范 `bad_stream_frame` 条件含 "**finish 之后**还有数据帧"（字面涵盖 [DONE] 之后） | CE-B：stop 流 + `[DONE]` + 一帧数据 | 按字面应 `bad_stream_frame` / 实测 exit 0 completed（实现有意把 [DONE] 后字节视为流外，见 `stream.at` acc_apply 注释；已提交测试只覆盖 finish 与 [DONE] **之间**的数据帧） | `harness/src/model/stream.at:232-235`；规范 `docs/specs/modules/harness-run-loop.md` §失败代码。二选一收口：规范缩句为 "在 finish 与 `[DONE]` 之间"（与实现、常见 SSE 语义一致），或实现改为拒绝。属规范精度修正，随 F-1 修复轮一并落账 |
| F-3 | S4 | 规范："`--max-steps` 必须是**无前导零的正十进制整数**" | `run --json --max-steps "" <prompt>`（空串 argv） | 按字面空串非该类整数应 `bad_args` / 实测当作未提供（缺省 8），exit 0 | `harness/src/main.at`（`max_steps_text.len() > 0` 守卫把空串跳过全部校验）。退化输入，非阻塞；补 `len()==0` 拒绝或规范注明空串按未提供 |
| 备注 | S4 | 非缺陷记录 | —— | ① `harness/prepare.py` `GENERATED_PATHS` 声明两次（同内容，纯冗余）；② `fixture.at` `stop_reverse` 成死代码（start/stop_all 拆分后无调用者）；③ `main.rs` 以 "argv 含字面 `run`" 判定启动 I/O 服务，`--profile run inspect-config` 等也会创建私有 run 目录与 watcher 线程（无契约可见影响，随 finish 清理）；④ 调用方提供的运行目录若残留 `ctl/cancel`，新进程启动即被取消（CE-C 实测）——控制入口归调用方所有，属合理语义，建议规范补一句；⑤ 对端停滞（不发字节也不断开）时驱动无读取期限、CLI 无界挂起——规范未承诺超时，建议列入已知限制；⑥ Auto→Rust 方向的 `.body`/`.req` 为直接写入（依赖 "先 body 后 req" 的写序；`.req` 被半读的理论窗口极小且未观测），规范"临时文件+改名"仅描述 Rust→Auto 方向，如实 | `harness/prepare.py`、`harness/src/host/fixture.at`、`harness/host/main.rs`、`harness/host/io_service.rs` |

## 冻结文档增量核对

- 新规范 `docs/specs/modules/harness-run-loop.md`（SD-01/SD-02）：命令行（`run [--json] [--max-steps] <prompt>`）、退出码 0/1/2/3/70/71/**130**、信封 `{v,seq,event,turn,step,data}`（seq 无空洞、turn 级 `step:null`、实时分片 `seq:null`）、13 事件序列、失败代码表、三档字节上限、取消边界与两入口、运行时策略（2^30 预算/64 MiB 栈/1 ms 定时器）——逐条与实测一致（CE-G/I、CE-C、CE-A、CE-J、V-02/03/04）。`request/prepared` 载荷七字段与 `turn.at` 渲染一致；工具 schema（含 `additionalProperties:false` ↔ `member_count==1`）与 `probe.at` 一致。
- 已知限制如实性：带转义长字面量二次成本、分片发布成本、仅 loopback、无凭据/真实模型留 M2——均如实。**唯一不实之处即 F-1 的 chunked 声明**（声称支持但跨读即坏）——修复代码或缩句（例如 "chunked 仅在块不跨 socket 读边界时"——不建议，应直接修传输）。建议随修补充 "无读取期限" 限制（备注⑤）。
- `harness-host.md` 增量（run 命令行、四新提供者、I/O 服务工作线程仅 loopback 出站）与 `fixture.at` `known_provider`、`io_service.rs` 一致；PLAN-108 的 `inspect-config`/`start --once` 语义未动（18/18 回归通过）。
- Design 014 §3 平台接缝段与 T-01 回执、实际代码分工（循环/协议/事件全在 Auto，Rust 只承载 socket/取消令牌/控制台信号，文件桥暴露全部字节）一致，诚实记录为上游工具链契约缺口；"Auto→Rust 公开能力后以直接绑定替换" 的退役路径明确。
- 路线 M1 行更新为 "已交付 PLAN-109（规范链接）"，指向 `../plans/archived/109-…`——该归档路径只在 merge 归档后存在，属 merge 门内的可接受前瞻链接（与 108 先例一致），不算误导；规范相对链接均可解析。
- Plan §5 全部条目已交付：CRLF/UTF-8/参数片拆分、单 choice、分片归并身份规则、finish+[DONE] 顺序、负控全表、V-02 字节切分点、第二请求样例、max_steps=8 缺省与 CLI 覆盖、SSE/参数/文本三上限、V-04 控制入口与 2 s 观察窗。

## 剩余收口门（merge 所有）

1. **修复轮（work）**：F-1（`io_service.rs` 跨读 body 缓冲）+ F-2（规范缩句或实现收紧）+ 建议同轮 F-3 与备注①②；修复须回放 CE-F、CE-B、现有 chunked/CRLF、identity 大块对照与 `test_109` 全量；其余本会话证据沿用。
2. Plan §9 增补本终审 `stage: review` 回执与本文链接（由调度者在主检出办理；本复审按授权不触碰 Plan）。
3. rebase 后 `wt-guard.ps1` clean、`--ff-only` 快进合回、worktree 与分支清理、组目录删除。
4. M1 路线归档路径落地（`docs/plans/archived/109-…`）、正式交付报告、scratch（`plan-artifacts/plan-109/review`）清理。

## 复审身份与 limits

独立终审 agent（ZCode CLI，GLM 承载的独立上下文；与实现会话无共享状态）。**未复核/复用项**：work 的 4 项判据灵敏度负控（改源不重准备、突变工具结果）按 §9 回执复用，本轮未重做；运行时特性微基准（char_at 8K/32K 计时、栈溢出阈值）复用 T-01 探针回执；控制台控制信号入口仅代码走查（Plan/spec 明文如此约定）；"cancel 落在 tool/call 提交与分派之间" 为构造性核验（见反例表末行）；`localhost` 字面量解析只取首个地址、无回退——未运行时验证（验收路径为 `127.0.0.1` 字面量）；停滞连接无界挂起为代码路径结论（未实际挂起复放）。除上述外，本文全部证据为本会话亲手执行。

---

# 修复轮 1 复审（repair round 1）

- 范围：修复提交 `c1212cb`（"fix(harness): keep chunked state across socket reads and tolerate slow response heads"），针对第 1 轮 F-1…F-3 与备注①②④⑤；对既有 AC 做回归复验。`git log 24e85a5..c1212cb` 恰一个修复提交（work 提及的 `d597ce0` 仅差误提交的 .pyc、已 amend 不在历史），树除未跟踪 `tests/__pycache__/` 外干净，实现零改动。
- **reviewed_commit `c1212cb53fa9965894ff8e433a23fd98d62ec019`**。复审人同第 1 轮（独立终审上下文），限制同前（不改实现、不触碰主检出、无 junction/symlink、不 push）。本轮新限制：对抗性输入由复审自写的 raw socket fixture 驱动（`plan-artifacts/plan-109/review/ce_109_r2.py`，逐字节时序可复现；首轮的 ce_109.py 复放沿用）。
- 依赖身份（本会话实测）：工具链同第 1 轮；`musk-next.exe` sha256 **`eb72d9c75e840cb81ba56be0e3c841d7b600d8779345b365ae7254af31818443`**（1 515 008 字节）——与 work 回执逐字节相同；provenance 全部来源哈希与 `c1212cb` 提交源相符（无陈旧，prepare 未重跑、按规约复用绑定产物）。

## 修复逐项核验（第 1 轮 → 本轮实测）

| 项 | 声称 | 本会话实测 | 判定 |
|---|---|---|---|
| F-1 | ChunkDecoder 改为跨读状态机；size 行/块跨读重组；截断仍发布已到字节；坏 size 行/块 >4 MiB/size 行 >4096 以 `io` 结束 | **部分成立**。size 行跨读重组成立（R2-1 十六进制内拆分、R2-2 CR/LF 间拆分、R2-4 带扩展均 95 字节精确、exit 0）；30 KB 单块 CE-F 复放 **exit 0 完成、content 30000 字符**（首轮 exit 1）；R2-7 截断块 50/512 字节仍全数发布后 `stream_truncated`（不发明数据）；R2-10 坏 size 行 → `io`（CLI `stream_io_error`）✅。**但状态机不跟踪块内剩余字节数**：`size` 从不递减，`take = size.min(held.len())` 在块的**数据本体**跨读且尾部与后续分帧/后块粘在同一读取时，把分帧与下一块的字节吞进数据（**R1-F-A**，见下）。已提交的 `test_v02_large_blocks_cross_socket_reads` 只覆盖单块流——溢出字节落在 `[DONE]` 之后被 SSE 层忽略，故测试通过而缺陷仍在 | **部分成立，引入残留 S2** |
| （work 自查新缺陷） | `read_head` 把 25 ms 读超时当 I/O 错误，慢对端在负载下误报 `stream_io_error` | R2-9：响应头拆两写、间隔 60 ms（>25 ms 超时）→ exit 0 完成；`WouldBlock/TimedOut → continue` 修复生效，且能解释 work 报告的负载下 503 例误报 `stream_io_error` | ✅ 修复成立 |
| F-2 | 规范缩句为 "finish 与 `[DONE]` 之间还有数据帧（`[DONE]` 之后的字节不属于流，忽略）"，实现不变 | CE-B 复放：stop 流 + `[DONE]` + 一帧数据 → exit 0 completed，与缩句后规范逐字一致。**判定：可接受**——与 SSE 语义及实现的有意设计（"流止于 [DONE]"）一致，缩句后的规范句精确无歧义；非契约变更，无需 revision | ✅（接受规范对齐） |
| F-3 | `--max-steps ""` → `bad_args field=--max-steps` | CE-H 复放 exit 2 `{"code":"bad_args","field":"--max-steps"}`；套件 `test_config_failures` 新增空串子例 ✓（`has_max_steps` 标志修复） | ✅ |
| 备注①② | 删重复 `GENERATED_PATHS`、死代码 `stop_reverse` | diff 确认删除；`prepare.py`/`fixture.at` 编译与行为不变（两套件全绿） | ✅ |
| 备注④⑤ | 已知限制补 ctl/cancel 残留与无读取期限 | 规范 diff 确认两条均已落账，与 CE-C 实测及代码一致 | ✅ |
| 备注③ | argv 含字面 `run` 即启动 I/O 服务，维持原状 | 接受（无契约可见影响）；`stream_io_error` 仍未列入规范失败代码表（R1-F-C，见发现表） | ✅（接受） |

## 本轮实测命令与计时（占用如实记录）

- 占用：开工时他方 2–4 个 cargo/rustc/nextest 进程，55 s 有界轮询 + 10 s 粒度 until 循环等待至归零后开工；以下计时均为空窗。
- `python tests/test_109_agent_loop.py`：**4 次全部 21/21 OK**（总 16.854s / 17.606s 及另两次；逐例最慢 `test_v03_output_limit_assistant_text` **3.497s / 4.263s**，`…text_under_the_limit` 2.715/2.780s，新例 `test_v02_large_blocks_cross_socket_reads` **0.935s**）——全部 ≤10s 门。
- `python tests/test_108_native_harness.py`：**18/18 OK**（1.547s）。
- 复审探针 `ce_109_r2.py`（14 例，单例 ≤0.5s）+ 首轮 `ce_109.py` 关键例复放 + R2-3 时序 66 次重复（见 R1-F-B）。

**负载下 ≥10 s 的判定**：work 在他方 cargo 批次（约 50–57% CPU）下 `test_v03_output_limit_assistant_text` 10.7–12.2 s、空窗复跑 4.151/3.896 s；本会话空窗实测 3.497/4.263s。**判定：可接受的负载失真，非用例固有超限，不要求修改**——该用例的固有成本是 256 KiB 文本的逐事件解码（约 60 个 4.5 KB 帧），空窗下稳定在 3–4.3 s，与首轮一致；10 s 门按"逐例实际耗时"评估，负载导致的墙钟拉伸按第 1 轮先例如实记录并以空窗复测为准。维持 test-discipline 的既有结论：不隐藏负载样本、不以此为通过依据。

## 复审自有反例（第 2 轮新增，期望 vs 实际）

| ID | 输入/设置 | 期望 | 实际 |
|---|---|---|---|
| R2-1 | size 行十六进制内拆分（`5f` → `5` \| `f\r\n`），50 ms 写间隔 | 完整重组，95 字节精确发布，exit 0 | 一致 |
| R2-2 | size 行 CR/LF 间拆分（`5f\r` \| `\n`） | 同上 | 一致 |
| R2-3 | 单块 95 字节、数据差 1 字节跨界，尾与 `\r\n0\r\n\r\n` 同读 | 95 字节精确、正常完成 | **溢出**：多数运行发布 102 字节（7 个分帧字节被吞进数据，因落在 `[DONE]` 后而侥幸不可见）；偶发合并读取时 95 字节正确 |
| R2-4 | size 行带扩展（`; ext=1; t`） | 扩展容忍、正常完成 | 一致 |
| R2-5 | 两块连在同一读取到达 | 两块依次解码、正常完成 | 一致 |
| R2-6 | 零块后随 trailer 字段 | 完成（trailer 静默丢弃） | 一致（建议规范脚注，S4） |
| R2-7 | 声明 512、只送 50 字节后 EOF | 已到 50 字节仍发布，终态 `stream_truncated` | 一致（published=50，不发明数据） |
| R2-8 | 零块后跟垃圾字节 | 完成并忽略垃圾 | 一致 |
| R2-9 | 响应头拆两写、间隔 60 ms（>25 ms 读超时） | 完成而非 `stream_io_error` | 一致（read_head 修复成立） |
| R2-10 | size 行非十六进制（`zz\r\n`） | 流以 `io` 结束 | 一致（CLI `stream_io_error`，退出 1） |
| **R2-11** | 块 1（79 B）数据第 20 字节处跨读，尾部与块 2 的 size 行及数据同读（250 ms 强制分离） | 两块依次重组（共 174 字节），content="AABB"，exit 0 | **R1-F-A**：exit 1 `stream_io_error`，仅发布 20/174 字节，end=`io` |
| **R2-12** | 块 1 差 1 字节，尾与块 2 同读（250 ms 分离） | 同上（79+95 字节，content="AABB"） | **R1-F-A**：exit 1 `stream_io_error`，仅发布 78 字节，end=`io` |
| CE-F 复放 | 30 KB 单块 chunked（首轮 F-1 原样） | 正常完成 | 一致：exit 0，content 30000 字符，发布 30101 字节=全部 SSE 字节 |
| CE-B 复放 | `[DONE]` 后一帧数据（identity） | 缩句后规范：忽略、完成 | 一致（exit 0） |
| CE-H 复放 | `--max-steps ""` | `bad_args` | 一致（exit 2，field=--max-steps） |
| 取消/关闭回收 | 套件 V-04 ×4（外部 `ctl/cancel`）+ 每个 http 用例的 `.close` 路径 | <2 s 释放、130、迟到帧零提交 | 一致（0.159s 级，断言齐全） |
| R1-F-B | 单块差 1 字节时序的一次性运行：解码侧发布恰 95 字节（单 chunk、end=eof、内容完整含 `[DONE]`）而 CLI 终态 `stream_truncated` | 完整流应完成 | **未复现**：针对性 66 次重复（含 40+20 次狩猎）0 次；机制未定位，如实登记为待观察项 |

## 本轮发现

| ID | 严重度 | 违反的判据 | 复现输入 | 期望 / 实际 | 位置 |
|---|---|---|---|---|---|
| R1-F-A | **S2（blocking，F-1 残留）** | 修复自带的规范句（harness-run-loop.md 平台接缝节）："一次 socket 读取的字节……块或 size 行跨读须重组"——跨读重组须保持载荷字节精确；已发布流出现非载荷字节即为违反 | R2-11/R2-12（块数据跨读 + 尾部与后续分帧/后块同读，250 ms 写间隔强制读边界）；辅助证据 R2-3 的 102/95 溢出与解码器 Python 转写模拟 | 块数据跨读时按**剩余字节数**截取（R2-11 应发布 174 字节、content="AABB"、exit 0）/ 实测 `size` 从不递减，`take=size.min(held.len())` 以**原始块大小**截取，越界吞并 `\r\n`、下一 size 行乃至下一块数据，流损坏（`io`/`stream_io_error` 或静默数据污染——后者仅因越界字节恰在 `[DONE]` 后被忽略而未暴露于已提交测试） | `harness/host/io_service.rs` `ChunkDecoder::push`（`self.size = Some(size)` 后永不递减；`take == size` 才清状态）。最小修复：把 `size` 语义改为**剩余字节数**（`take` 后 `self.size = Some(size - take)`，归零转入 after_data），修复后回放 R2-11、R2-12、R2-3、CE-F、`test_v02_large_blocks…`、CRLF/chunked 用例与两套件 |
| R1-F-B | S4（未复现观察，非确认缺陷） | —— | 单块差 1 字节时序（0.05/0 s 间隔）10 次中出现 1 次：解码侧恰发布完整 95 字节（单 chunk、end=`eof`）而 CLI 终态 `stream_truncated` | 完整流应完成 / 实测 1 次偏离；66 次针对性重复（含两次狩猎循环）未再现，机制未定位 | 观察/轮询交界（`io_service.rs` 与 `bridge.at` 的 chunk/end 发布-轮询次序）；登记为修复轮 2 的伴随观察：修复 R1-F-A 时以同一 harness 监视 `exit!=0 ∧ published==完整载荷` 组合，若再现即定位 |
| R1-F-C | S4 | 规范失败代码表缺 `stream_io_error`（该码现可由畸形 chunked 分帧输入确定性到达，R2-10） | `zz\r\nhello\r\n0\r\n\r\n` | 规范表应含 `stream_io_error`（条件：传输读错误/坏分帧致流以 `io` 结束）/ 实测表无此码 | `docs/specs/modules/harness-run-loop.md` §失败代码；随 R1-F-A 修复轮一并落账 |
| R1-F-D | S4 | 非缺陷记录 | —— | ① 零块后的 trailer 字段被静默丢弃（RFC 9112 允许，建议规范脚注）；② `leftover()` 的"截断残留发布"分支实际不可达（push 总是即时发布已到数据字节，循环出口时 `size.is_some() ⇒ held` 为空）——无害死代码，可删或留注释；③ 已提交 `test_v02_large_blocks_cross_socket_reads` 对剩余字节计数不敏感（溢出字节落在 `[DONE]` 后），修复轮应补一个"跨读块 + 后续块"形状的用例（R2-11 即模板） | `harness/host/io_service.rs`、规范、`tests/test_109_agent_loop.py` |

## 回归复验（第 1 轮已过 AC）

109 套件 21/21 ×4、108 套件 18/18 ×1：V-01/V-02（第二请求=已提交 request/prepared、与 §5 样例语义相等）、V-03 全部负控与界限、V-04 取消回收均与首轮结论一致，无回归。首轮反例中不受 F-1 影响的 CE-A/C/E/G/I/J 本轮套件或复放路径继续成立。

## 结论（修复轮 1）

**needs_fix**。第 1 轮 F-2（规范缩句，判定可接受）、F-3 与备注①②④⑤全部收口；work 自查的 read_head 超时缺陷修复成立（R2-9）；负载下 ≥10 s 判定为环境失真（空窗 3.5–4.3 s，不要求改）。但 F-1 的修复只覆盖了 size 行/块起点跨读，**未跟踪块内剩余字节数**（R1-F-A，S2）：块数据跨读且尾部与后续分帧同读时分帧与下一块字节被吞进数据，R2-11/R2-12 确定性复现（`stream_io_error`、发布 20/78 字节而非 174），已提交新用例因溢出字节落在 `[DONE]` 后而对该不变量不敏感。修复面小（`size` 改为剩余计数），其余本会话证据继续有效。另登记 R1-F-C（规范补 `stream_io_error`）与 R1-F-B（未复现的一次性截断观察）随修复轮处理。

## 剩余收口门（merge 所有，更新）

1. **修复轮 2（work）**：R1-F-A（剩余字节计数）+ R1-F-C（规范失败表补 `stream_io_error`，可并手 trailer 脚注）；修复须回放 R2-11/R2-12/R2-3/CE-F 与套件全量，并按 R1-F-B 的观察条件监视；首轮其余证据沿用。
2. Plan §9 增补终审与修复轮 `stage: review` 回执（调度者在主检出办理）。
3. rebase 后 `wt-guard.ps1` clean、`--ff-only` 快进合回、worktree 与分支清理、组目录删除。
4. M1 路线归档路径落地、正式交付报告、scratch（`plan-artifacts/plan-109/review`）清理。

---

# 修复轮 2 复审（repair round 2，末轮）

- 范围：修复提交 `f95eadd`（"count down a split chunked block and retry a contested publish"），针对 R1-F-A（S2）、R1-F-C、R1-F-D③ 与 R1-F-B 的候选机制；对既有 AC 做回归复验。`git log c1212cb..f95eadd` 恰一个修复提交，树除未跟踪 `tests/__pycache__/` 外干净，实现零改动。
- **reviewed_commit `f95eadd2c83f16eb8a948b75ee371e1580e404fe`**。复审人同前两轮（独立终审上下文），限制同前；对抗输入仍由 `plan-artifacts/plan-109/review/ce_109_r2.py`（本轮新增 N3 系列）驱动。
- 依赖身份（本会话实测）：工具链同前；`musk-next.exe` sha256 **`df5c745133f9aa16d5b37665259fff08a57cc733ba14af4a1d4fae26b02f9fad`**（1 516 544 字节）——与 work 回执逐字节相同；provenance 与 `f95eadd` 提交源相符，无陈旧（prepare 未重跑、按规约复用绑定产物）。

## 修复逐项核验（修复轮 1 → 本轮实测）

| 项 | 声称 | 本会话实测 | 判定 |
|---|---|---|---|
| R1-F-A | `push` 对跨读块按剩余字节数截取（`self.size = Some(size - take)`） | **全部复放转绿且字节精确**：R2-11 → exit 0、content "AABB"、发布 **174 = b1+b2 精确**（修复轮 1 为 20 字节/`io`）；R2-12 → exit 0、174 精确（原 78/`io`）；R2-3（单块差 1 字节）→ 发布 **95 精确**（原 102 溢出）；CE-F → 发布 **30094 = SSE 体长精确**（原 30101，7 字节溢出消失）、content 30000 字符。新对抗例：N3-1b 三个连续块各"差 1 字节"跨读（150 ms 强制分离读）→ exit 0、content "AABBCC"、发布 253 精确；N3-2b 块尾 CRLF 与下一 size 行+下一块同读 → 同；N3-3 拆分块尾与两个后继块同读 → 发布 269 精确；N3-4/R2-7 截断块 → 已到字节照常发布（50）、终态 `stream_truncated`。判据灵敏度跨二进制成立：同一 R2-11/12 在 `c1212cb` 产物上红、在 `f95eadd` 产物上绿 | ✅ **收口** |
| R1-F-C | 规范失败表补 `stream_io_error` | 规范 diff 落账："连接中断或读写出错；chunked 分帧畸形（大小行非法、超过 4 MiB 的块、块尾不是 CRLF）"——三个条件均在解码器中有对应实现且 R2-10 实测吻合；同处补记 "trailer 丢弃、终止块前断开时已读块内字节照常交付"（R2-6/R2-7 实测一致） | ✅ 收口 |
| R1-F-D③ | `test_v02_large_blocks_cross_socket_reads` 改为敏感形状 | 30 KB content 块（跨读）+ 10 ms 后独立的 stop 帧 + `[DONE]`（各自成块），chunked 与 identity 双路，断言 content = 30000×"x"+"完成"——旧解码器在该形状下必然损坏第二块 size 行（R2-11 同形已证红），新形状 institutionalize 了倒计时不变量；套件 4 轮全绿（1.022/1.017/… s） | ✅ |
| R1-F-B | publish 竞争丢失假设：`publish()` 失败曾静默返回丢 chunk；现重试 16 次 × 2 ms、尝试间删除 tmp | 机制审查见下节。**判定：作为同类危害（静默丢 chunk）的加固成立，但与首轮记录的观察证据不符**——那次观察中 chunk 文件在（95 字节完整、end=eof）而 CLI 终态 `stream_truncated`；publish 丢弃只会让 chunk 缺席，不会让已发布的完整 chunk 误报截断。故 **R1-F-B 仍为未复现的未解释观察**（work 25+25 次、本会话 66 次 + 本轮套件/探针数十次均 0 复现），如实记为 standing limit，不作为缺陷 | ✅ 加固成立；观察项保持 open |

## publish 重试的风险审查（work 请求项）

- **顺序**：`serve_stream` 单线程顺序发布 chunk k、k+1…；重试只推迟同线程的后续发布，Auto 侧按递增 index 轮询、只有见到 k 才读 k——不可能乱序。`.end` 恒在全部 chunk 之后发布。
- **关停**：重试上界 16×2 ms ≈ 32 ms/次，且 cancel/stop 在每次发布之间检查；`finish()` join worker 的额外等待有界。病态上界（64 KiB 事件 = 512 chunk 且每次发布都竞争满 32 ms）≈ 16 s 延迟——需要外部扫描器持续占用每一个 tmp 文件才成立，实际不可达；不构成挂起。
- **永久失败的 Auto 侧视角**：16 次全败后 `publish` 仍静默放弃 → chunk k 永不出现 → Auto 停在 k 轮询（无 `.error`/`.end`），运行挂起直至调用方取消——与修复前相同的残余失效模式，仅概率降低 16×。**S4 建议**（不阻塞）：放弃时改为结束流并以 `io` 原因发布 `.end`，让 CLI 得到 `stream_io_error` 而非无限等待。tmp 每次尝试由 `File::create` 截断、写后即关、改名前已闭合，attempt 间 `remove_file`——无句柄泄漏。
- **顺带观察（S4，外观性）**：`.end` 原因相对进程结束存在竞态——若 Auto 在服务线程观察到 `.close` 之前完成并退出，`finish()` 置位取消令牌，`end` 文件会记 `cancelled` 而非 `eof`（N3-1 首轮实测命中一次）。事件流与退出码不受影响（契约在 CLI 侧），`.end` 是传输侧诊断；如后续有消费者依赖 `.end` 原因再立任务。

## 本轮实测命令与计时（占用如实记录）

- 占用：开工时他方 4–6 个 cargo/rustc/nextest，10 s 粒度有界 until 循环等待至归零后开工；计时均为空窗。
- `python tests/test_109_agent_loop.py`：**4 次全部 21/21 OK**（总 17.150s / 17.688s 及另两次；逐例最慢 `…assistant_text` **3.978s / 4.230s**，`…text_under_the_limit` 2.881/2.997s，新形状 `test_v02_large_blocks_cross_socket_reads` **1.022s**）——全部 ≤10s 门。
- `python tests/test_108_native_harness.py`：**18/18 OK**（1.439s）。
- 探针 19 例（R2-1…12 + CE-F/B/H + N3 系列，含修正后的 N3-1b/N3-2b）：单例 ≤0.55s，全部符合上表。

## 结论（修复轮 2，末轮）

**pass**（reviewed_commit `f95eadd`）。R1-F-A 以字节精确判据收口（跨二进制红→绿：R2-11/12 在 `c1212cb` 产物失败、在 `f95eadd` 产物通过，且新增发布总量=载荷精确核对）；R1-F-C 规范落账与实现一致；R1-F-D③ 测试形状不再不敏感；publish 重试经风险审查无乱序/挂起/句柄问题。AC-01–04 以本会话四轮套件与探针证据成立，无回归。**随 pass 一并记录的 standing limits（均非阻塞）**：① R1-F-B 一次性观察仍未解释、未复现（work 50 次、本会话 ≥66 次 0 复现）——publish 加固属同类危害的合理防御但不解释该证据，若再现以 Auto 侧轮询决策日志为首要定位手段；② publish 永久失败仍静默（建议改为以 `io` 收束，见上）；③ `.end` 原因的完成/取消竞态（外观性）；④ `leftover()` 不可达分支保留。AC-02 的 chunked 支持声明自此以跨读对抗证据成立。

## 剩余收口门（merge 所有）

1. Plan §9 增补终审与两轮修复 `stage: review` 回执（调度者在主检出办理）。
2. rebase 后 `wt-guard.ps1` clean、`--ff-only` 快进合回、worktree 与分支清理、组目录删除。
3. M1 路线归档路径落地、正式交付报告、scratch（`plan-artifacts/plan-109/review`）清理。
