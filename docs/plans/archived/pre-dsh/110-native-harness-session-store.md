---
plan_id: PLAN-110
status: archived
completion_kind: delivered
cleanup_state: cleaned
feature_name: 原生会话日志、独占写租约与恢复
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-11T18:10:00+08:00
plan_revision: 3
current_step: 6
total_steps: 6
supersedes_spec_components: []
new_spec_components:
  - docs/specs/modules/harness-session-store.md
touched_goals:
  - goal-agent
  - goal-security
---

# PLAN-110 · 会话日志与恢复

## 0. 变更摘要

为 109 已交付的动态循环接上 Musk v1 磁盘日志，实现退出后继续、可验证回放、会话级互斥与进程中断恢复。

r2 固定日志物理边界、交接给下一请求的恢复语义和三个可命中的强杀停点。每个停点用独立的外部副作用计数作判据。

## 1. 目标

- 同一工作区内用额外进程读出或续跑已提交会话，第二请求重建已结算的模型输入。
- 落盘失败、无尾换行、中段损坏、未知版本、不同工作区和写者竞争可区分和复现。
- 运行进程中断时能沿已提交事实恢复。已有结果不重跑，结算不明确的工具调用留下可核查记录。

## 2. 架构方案

`run [--session <id>] → SessionStore → 创建或获得写租约 → v1 追加与同步 → 投影 → Run/inspect/list`。磁盘 Store 与内存 Store 实现同一接口。写入路径收敛在会话所有者内。终止测试用外部 fixture 控制停点，存储校验以实际文件和实际下一请求为准。

## 3. 技术栈

新增 `harness/src/session/` 下的持久后端和真实 CLI 集成用例。Auto 定义记录、恢复选择与错误合同，Rust 可承接 Windows OS 文件锁、同步、CRC 和文件 I/O。实现选择具备跨平台对应实现的 OS 原语。本计划实际验收 Windows 上的进程终止语义。

## 4. 需求分析与背景调查

前置是 PLAN-109 交付的 SessionStore、工具调用与结果信封、脚本化模型和可捕获请求的 HTTP fixture。旧版 Musk 有自身的会话文件和 HTTP 读侧。新版使用独立根，保留旧接口。`DSH v4` 的 lease、头部读取与格式拒绝为语义参考，Musk 自有格式和文件名。只写 auto-musk 新包及验证。

[设计 §4](../../../designs/014-native-harness.md#4-轮次会话与恢复) · [M1 路线](../../../roadmaps/native-harness.md#m1--windows-原生-headless-闭环) · [DSH JSONL 实现](https://github.com/deepseek-ai/deepseek-harness/tree/dsh-v0.2.2-rc.5/packages/session/session-persistence-jsonl)

## 5. 详细设计

### v1 日志和租约

每个会话位于 `<home>/sessions/<id>/`，使用同目录下稳定的 `journal.lock` 和 `journal.jsonl`。命令接受限定为 ASCII 字母、数字、下划线和连字符的非空会话 ID，拒绝路径分隔或逃逸。工作区按实际打开时的规范化路径身份绑定。日志第一行为 `{"kind":"header","format":1,"session_id":"s1","workspace_id":"..."}` 对应的校验信封，之后是 109 的已提交事件信封。每条的物理形式为 `{"body":<原始 JSON>,"crc32c":"八位小写十六进制"}\n`，CRC32C 针对 `body` 原始 UTF-8 JSON 字节，读取端校验原始字节而非重新序列化。单行上限 1 MiB，超过上限直接拒绝。示例事件行如下。

```json
{"body":{"v":1,"seq":1,"event":"turn/start","turn":1,"step":null,"data":{}},"crc32c":"7b214188"}
```

会话的写锁和完整读锁由 OS 对稳定锁文件维护。写者用非阻塞独占锁，`inspect` 用非阻塞共享锁，打开日志和最终校验都在锁的生命周期内。v1 保持锁文件路径和身份，释放锁通过关闭句柄，不依赖删锁文件或等待超时撤销。新会话持独占租约初始化完整且校验有效的头部，只有头部发布后才确认创建。`list` 只读取完整有效的头部。

追加顺序为生成完整行及换行、写入、同步成功、最后对调用方发布该 committed 事件。依赖该事件的模型请求或工具分派同样受此顺序约束。同步失败返回 `session_sync_failed`，当前运行停止发送后续请求或分派工具，且不发布该事件的成功提交确认。新进程恢复时仍以磁盘上的完整有效前缀为准。文件同步和停点验证覆盖进程强制终止，断电属于另外的持久性验证。

`inspect <id>` 持共享租约读取完整历史，活动写者期间返回 `session_busy`。`list` 可读不可变元数据。`run --json --session <id> <prompt>` 仅接管已存在的本工作区会话，找不到时返回 `session_not_found`。命令参数非法退出 2，存储或会话拒绝退出 1，成功退出 0。无终止换行的尾行视作不完整帧，`inspect` 返回已有合法前缀、无文件修改，可写恢复持租约才可截去该尾行。带换行的坏 CRC 或无效 JSON、序号缝隙、未知版本及工作区不匹配分别报 `session_bad_frame`、`session_bad_seq`、`session_bad_version`、`session_workspace_mismatch`，拒绝前后日志字节不变。完整、连续且校验有效的行是恢复证据，包含进程终止时尚未向上层确认的完整行。

### V-04 的三个强杀停点

fixture 工具对会话、turn、step、call ID 在独立文件中累加外部次数，完成写入和同步后才返回 `{"text":"M1-A"}`。测试构建在下表三个位置通过外部握手通告并阻塞。驱动器先检查握手名称和当时外部计数，再强制结束并等待子进程真正退出。每个停点使用独立 home，在新进程执行续跑后检查工具外部计数、有效日志和下一模型请求的 tool role 消息。

| 停点 | 触发位置与杀前判据 | 恢复后判据 |
|---|---|---|
| before-dispatch | `tool/call` 已同步，执行体尚未进入，外部计数 0 | 结果为 `{"code":"tool_outcome_unknown"}`，外部计数仍为 0 |
| after-effect | 执行体的外部计数已写入并同步为 1，宿主尚未追加 `tool/result` | 结果为 `{"code":"tool_outcome_unknown"}`，外部计数仍为 1。此停点必须证明副作用实际发生 |
| after-result-sync | `tool/result` 已同步，尚未对 CLI 发出该提交确认，外部计数 1 | 沿用 `{"text":"M1-A"}`，外部计数仍为 1。CLI 上未见确认不影响恢复事实 |

恢复对悬空意图追加一次配对 `tool/result`，沿用 109 的 `call_id`、`name`、`content`，未知结果的 content 按上表。已结算的调用沿用原记录。如果已提交的 assistant 声明工具调用，但尚无 `tool/call` 意图，为该调用配对 `{"code":"tool_not_dispatched"}`。尚未闭合的 step 和 turn 先写缺失的结束事件，`turn/end` 记录 `outcome=failed,code=interrupted`。显式提交下一输入后才开始新 turn。再用第三个进程恢复一次，旧调用的 result 数仍为 1，外部计数不增加。恢复路径不重新分派任何历史调用。

### 规范增量

| ID | 目标 | 前后行为 | 验收 |
|---|---|---|---|
| SD-01 | `docs/specs/modules/harness-session-store.md` | 以内存为默认实验存储，增加独立磁盘格式、CLI 继续与只读回放 | AC-01、02 |
| SD-02 | 同上 | 建立租约、坏尾规则、写失败与中断工具的明确语义 | AC-02、03、04 |

完成后回标 M1，并向 111 提供有效 v1 样本、恢复用例和日志负控。

## 6. 测试设计

| 用例 | 实际入口与闭合证据 | AC / owner_stage |
|---|---|---|
| V-01 | 进程 A 发起模型和工具轮次后正常退出。进程 B 从相同 home 执行 `run --session`，捕获模型输入，校验历史、旧结果、追加序号和会话身份 | AC-01 / work |
| V-02 | 用 §5 的真实 v1 fixture 分别注入未来版本、损坏的完整行、序号断点和无换行尾部。比较 `inspect` 与续跑的退出分类及文件 SHA-256，只有持租约恢复半条尾部可截短。以可解析但校验错误的完整行作负控 | AC-02 / work |
| V-03 | 进程 A 持写锁并停在可控点，进程 B 尝试继续和完整只读，二者见忙。`list` 可读头部。错误工作区拒绝。终止 A 后验证新写者继承同一日志。注入 sync 失败，断言无下一模型请求和工具分派 | AC-03 / work |
| V-04 | 将 §5 的三个停点各做一个有硬超时的独立子进程用例。对比杀前握手、磁盘前缀和计数，验证续跑请求的确切结果、恢复后计数与第二次恢复的唯一结果 | AC-04 / work、review |
| V-05 | 生成固定长会话，比较 `list` 与 `inspect` 的 I/O 范围，`list` 可读有效头部并跳过故意破坏的尾部，完整读取必须报告损坏 | AC-02 / review |

全部待执行。编译 CLI、生成 fixture 和校验固定产物在准备阶段完成。普通用例只消费固定产物，分别记录每个停点含启动、握手、强杀、回收和文件验证的耗时，新增用例及包装器各不超过 10 秒。回执保存进程退出码、停点、杀前后计数、文件切片与摘要、下一请求和夹具身份。

## 7. 验收标准

- [x] AC-01 新进程从已提交磁盘事实重建请求并正常续跑，旧 session 数据独立。
- [x] AC-02 只读和可写恢复对合法、未知格式、损坏和半条记录给出相应结果，必要的诊断留档。
- [x] AC-03 同一会话单写者，工作区绑定和坏写处理在真实子进程证据中成立。
- [x] AC-04 三个真实强杀停点均能恢复。执行前为 0，执行后未落结果为 1，结果同步后为 1。恢复不得增加次数，模型历史应分别收到未知、未知、已提交的结果，重复恢复保持唯一结果。

## 8. 执行步骤

计划 worktree `D:/autostack/.wt/musk-110/auto-musk`，分支 `plan-110-dev`。开工时登记任务、派工、前置与 V 编号。Flash 为 DeepSeek Flash，先定型由负责人或资深工程师处理，独立复审使用不同于实施的上下文。

- [x] T-01 派工=先定型，前置 109。负责人以独立小探针验证 Windows 共享/独占租约、同步和进程握手，冻结 v1 编码、正反样本与三窗状态表。真实 Store 的三个强杀停点由 T-04 验证（owner_stage: work，V-02–04）。
- [x] T-02 派工=Flash，前置 T-01。实现磁盘 Store、帧校验、只读、CLI 选择、租约接线及同步失败分类（owner_stage: work，V-01–03）。
- [x] T-03 派工=先定型人确认恢复状态表，Flash 按签收结果实施，前置 T-02。接线半行恢复与结果未知，核对关闭事件顺序、中途中断后及重复恢复的行为（owner_stage: work，V-02–04）。
- [x] T-04 派工=Flash，前置 T-01、T-03。建立 fixture 握手与子进程控制入口，执行三个停点，冻结外部计数和实际后续请求证据（owner_stage: work，V-01–05）。
- [x] T-05 派工=独立复审，前置 T-04。重点在冻结提交重放 after-effect、after-result-sync、同步失败及竞争，检查外部计数和实际下一请求（owner_stage: review，AC-01–04）。
- [x] T-06 派工=合入负责人，前置 T-05。核验 v1 模块 Spec 快进、回标 M1 并传递 111 的复验入口和原始证据（owner_stage: merge，SD-01、02）。

## 9. 复审记录

- stage: new，PLAN-110 r1，outcome: pass，next: work after PLAN-109。当前证据是设计、M1 与 DSH V4 的参考源码，实际 Musk v1 尚未实现。
- stage: new，PLAN-110 r2，outcome: pass，next: work T-01 after PLAN-109。依据用户确认的开工审计修复范围、r1 锚定提交 `0914286` 和本次 §5–8。小模型实施从已签收的编码、锁与停点证据开始。

- stage: work，PLAN-110 r3，outcome: execution_done，next: review T-05。worktree `D:/autostack/.wt/musk-110/auto-musk`，分支 `plan-110-dev`，基线 `5fc3440`，提交 `e435364`（实现）、`c29dfce`（验收套件）、`14f9b8b`（规范）、`527c8c5`、`111639a`（套件稳健性）、`a9e3b7e`（规范补诊断先后）。未修改任何依赖仓；Auto `auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`、`rustc 1.98.0`；`musk-next.exe` sha256 `c76b1ed0…ac73397e`（1 864 192 字节），来源与提交树逐项相符。

**T-01 核实结论**

- Windows 租约探针（`plan-artifacts/plan-110/probe_lock.rs`）：`LockFileEx` 独占与共享互斥、共享与共享并存、持有者被强杀后锁随句柄释放、显式解锁后可再取，均符合 §5。服务对稳定的 `journal.lock` 取非阻塞锁，写者独占、`inspect` 共享，不删锁文件。
- 落点：日志服务用手写 Rust（`harness/host/session_service.rs`：OS 锁、写入并同步、CRC-32C、帧校验、夹具工具的外部计数、停点握手），Auto 驱动经运行目录内的请求/应答文件调用它（`harness/src/session/disk.at`）。记录格式、恢复选择、错误合同、投影和已提交事实全在 Auto 源。与 PLAN-109 的平台接缝同类，同为上游工具链契约缺口。
- 帧编码：`{"body":<原始 JSON>,"crc32c":"八位小写十六进制"}\n`，CRC-32C（Castagnoli，反射，初值与异或 FFFFFFFF）覆盖 `body` 原始字节；§5 示例行经独立实现复算为 `7b214188`，与计划一致。夹具工具的外部计数在 `sessions/<id>/effects/<turn>.<step>.<call_id>`，写入并同步后才返回结果。

**计划文本之外的两个落点**

- 创建与续跑分开：`--session <id>` 只接管已存在的会话（`session_not_found`），`--session <id> --new-session` 创建（`session_exists`）。§5 只规定了接管失败码，没有规定首次创建的入口。
- 工作区是进程的规范化当前目录。`inspect` 输出已提交事件信封（合法前缀）；`list` 只报告头部属于当前工作区的会话。

**实测（`tests/test_110_session_store.py`，14 个用例）**

机器自始至终有其他计划的 cargo 任务，没有空窗；每轮记录占用，最慢用例 1.170 s，远低于门限，负载不改变任何结论。

| 范围 | 结果 | 准备/执行 |
|---|---|---|
| `python harness/prepare.py`（末次，对应提交树） | 退出 0 | 72.8 s |
| `test_110`，连续 3 次（占用进程 5 / 6 / 8，CPU 44% / 54%） | 14/14 OK ×3 | 7.633 / 7.759 / 6.705 s |
| `test_109`，同一产物（占用 7，CPU 62%） | 21/21 OK | 18.958 s |
| `test_108`，同一产物（占用 9，CPU 80%） | 18/18 OK | 2.692 s |

三个强杀停点各自的握手、外部计数与续跑后下一请求里的 tool 消息：before-dispatch 为 0 / `{"code":"tool_outcome_unknown"}`，after-effect 为 1 / `{"code":"tool_outcome_unknown"}`，after-result-sync 为 1 / `{"text":"M1-A"}`；第三个进程再次接管时不追加任何旧调用的结果，计数不变。

**实现中发现并修掉的问题**

- 负责人先写的服务初稿在执行 agent 手里修了 6 处：`stop` 分支的返回类型、历史发布跳过第 1 条、`list` 读整本日志且空 home 产出非法 JSON、`session/hist` 目录未创建、新会话的事件计数下溢、复用运行目录时陈旧请求被再次服务。
- 执行 agent 自己的实现错误 4 处（工具请求的字段格式、`open` 的出参列表被预填、恢复时 `next_seq` 没有前进、`list` 的应答被当作 `ok` 行解析），均由套件抓出。

**随 execution_done 交复审的未决项**

- 停点用例的一个罕见抖动：约 30 次运行里有 2 次，被停在停点的子进程在停住之前以退出码 1 结束（stderr 为空）。补充子进程 stdout 的诊断提交之后约 30 次未再出现，三次正式运行里也没有；机制未定位。
- 租约先于内容检查：写者持锁期间，另一个工作区的续跑得到 `session_busy` 而不是 `session_workspace_mismatch`。已写进规范，V-03 的不匹配检查在强杀之后做。
- 同步失败后不再有 `turn/end`：提交通道已经不可信，运行以退出 1 和一条 stderr 诊断结束。
- stage: review，PLAN-110 r3（终审），outcome: pass，next: merge。reviewed_commit `a9e3b7e`（复审提交 `d5f6350`，仅文档）。独立终审 agent 在分离上下文执行：`test_110` 14/14 OK ×4（最慢 1.054 s）、`test_109` 21/21、`test_108` 18/18；23 项自设场景全部符合契约，包括表外四种强杀状态（`turn/start` 后、`step/start` 后、`request/prepared` 后、`assistant/message` 后 → `tool_not_dispatched`）、一条 assistant 消息声明两个调用而只提交了一个意图、第二 turn 中途的同步失败、24 个并发 `inspect`、大小写 CRC 与超 1 MiB 的行。见[终审记录](../../../reviews/110-native-harness-session-store.md)。
- 已知边界（随 pass 记录，均非阻塞）：`inspect` 接受字符串形式的 `seq`/`format` 而续跑拒绝（本项目的写者不会产出）；创建时头部若写坏且无后续同步，会话永久不可读（代码走查，无注入路径）；1 MiB 上限只有复审的运行时检查，没有验收用例；停点子进程的罕见抖动在复审约 170 次运行里未再现，记为未复现而非已解决。
- stage: merge，PLAN-110 r3，checkpoint: landed + canonical_verified。rebase 前后 `wt-guard` 均 clean；`git rebase main` 后 `git range-diff` 七个补丁逐条等价（`e435364→fd3e3f3`、`c29dfce→c9149c7`、`14f9b8b→44cb2af`、`527c8c5→d928a04`、`111639a→5b06367`、`a9e3b7e→41e8ec1`、`d5f6350→7b2e9ac`）；`git merge --ff-only plan-110-dev` 快进落地到 `7b2e9ac`。落地后的 `harness/` 与 `a9e3b7e` 逐字节相同，落地树上复跑 `test_110` 14/14 OK（5.772 s）、`test_109` 21/21 OK（17.085 s）、`test_108` 18/18 OK（1.482 s）。规范 `harness-session-store.md` 及交叉引用即冻结的文档增量。
- stage: merge，PLAN-110 r3，checkpoint: cleaned（delivered）。`plan-110-dev` 已确认为主分支祖先后删除；worktree `D:/autostack/.wt/musk-110/auto-musk` 移除前 `wt-guard` clean，树内只剩测试运行留下的 Python 缓存；组目录已空并删除；暂存区 `D:/autostack/plan-artifacts/plan-110`（462 个文件，全部为本计划会话产生）在证据折叠进本文件、复审记录与交付报告后整目录删除，并登记到保留登记表。无持有项。

## 10. 待澄清事项

T-01 定型人验证 Windows 的共享/独占锁与进程终止释放，确认 §5 顺序下的实际同步和超时分类。锁/同步原语或 after-effect 握手无法证明时，先交最小复现并保持后继任务等待。111 集成以前须有 110 的三窗证据。
