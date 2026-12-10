# PLAN-109 终审 · 流式模型与 Agent 循环

- Plan：[109-native-harness-agent-loop](../plans/109-native-harness-agent-loop.md)，`plan_revision: 3`，`status: execution_done`（r3 已在主检出以 `87a8209` "docs(plan): record PLAN-109 work completion" 落账）
- review_scope：**final**（T-05，owner_stage=review）
- 复审人：独立终审 agent（ZCode CLI 独立上下文，非实现会话；实现会话的内部检查不能替代本终审）。限制：只读实现与规范，不得修改实现/测试/规范/Plan；不触碰主检出；任何位置不得制造 junction/symlink（全程已核验 worktree 无 ReparsePoint）；不 push、不 merge、不 rebase。未复核项如实列于[文末](#limits)。临时复放件在 `D:/autostack/plan-artifacts/plan-109/review/`（scratch，可复现输入均已内联于本文）。
- worktree：`D:/autostack/.wt/musk-109/auto-musk`，分支 `plan-109-dev`，基线 `ef47c0e`，**reviewed_commit `24e85a5bf6fb88e60640142d0a8a225837f3684c`**（`24e85a5` "feat(harness): add the agent turn loop and streaming model providers (PLAN-109)"）。`git log ef47c0e..HEAD` 恰一个实现提交；全程树仅含未跟踪的 `tests/__pycache__/`（历次运行 PY 缓存，非实现改动），实现零改动。
- 语义基线：Plan r3 §5–§8；交付规范 `docs/specs/modules/harness-run-loop.md`（SD-01、SD-02）随 `24e85a5` 入库；另触 `harness-host.md`（run 命令与四个新注册提供者）、Design 014 §3（平台接缝段）、M1 路线行。
- 依赖身份（本会话实测，读自 `harness/build/provenance.json` 并与提交源逐一哈希比对）：`auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`（sha256 `ce22a346…f35dcb37`，`D:/autostack/auto-man/target/debug/auto.exe`）、`rustc 1.98.0 (88d9e12ae 2026-08-18)`、`musk-next.exe` sha256 **`4228236170a78cb183d38fe3fb25f0d594755e496f212e99643ff5465ad9ba83`**（1 511 424 字节）——与 work 回执逐字节相同，A2R proof `engine=a2r, a2r_dispatches=1, legacy_dispatches=0`（17 modules）。未修改任何依赖仓。Python 3.14（`C:\Python314`）。

## 结论

**needs_fix**（reviewed_commit `24e85a5`）。四条 AC 的验收证据全部以本会话亲手执行成立（AC-01–04 详见表），20 个新增用例 4 轮全绿、逐例最慢 4.719 s，T-05 规定的三项复放（完整参数无 DONE 负控、经控制入口的真实取消、第二请求重建）全部独立复验通过，自设的 10 项区分性反例中 8 项符合契约。但存在 **1 个 S2 契约内缺陷（F-1：宿主 I/O 服务的 chunked 解码按单次 socket 读独立解析，任何跨读边界的 chunked 块自第二读起整段丢字节，30 057 字节合法流只送达 3 937 字节，终态误报 `stream_truncated`）**，规范明文声称支持 "identity 与 chunked"，已提交的 chunked 用例因分块与读边界恰好对齐而未暴露；另有 1 个 S3 规范精度缺口（F-2：`[DONE]` 之后的数据帧被静默忽略，而规范 `bad_stream_frame` 条件字面含 "finish 之后还有数据帧"）与 1 个 S4 用法边界（F-3：`--max-steps ""` 被当作未提供）。修复面小且局部（`io_service.rs` 的 body 缓冲跨读保持），不影响本会话已取得的其余证据；修复轮须回放 CE-F 与现有 chunked/identity 对照。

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
