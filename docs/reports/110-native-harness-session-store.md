# PLAN-110 交付报告 · 原生会话日志、独占写租约与恢复

> 2026-12-11。[Plan](../plans/archived/pre-dsh/110-native-harness-session-store.md) · [复审记录](../reviews/110-native-harness-session-store.md) ·
> 现行契约 [harness session store](../specs/modules/harness-session-store.md) · [harness run loop](../specs/modules/harness-run-loop.md) ·
> [设计 014](../designs/014-native-harness.md) · [路线 M1](../roadmaps/native-harness.md)

## 交付范围

- Musk v1 会话日志：`<home>/sessions/<id>/journal.jsonl`，帧为 `{"body":<原始 JSON>,"crc32c":"…"}`，CRC-32C 覆盖
  `body` 原始字节；首帧头部绑定会话 ID 与工作区（进程的规范化当前目录）；之后是 PLAN-109 的已提交事件信封。
- 租约：写者对稳定的 `journal.lock` 持非阻塞独占锁，`inspect` 持共享锁，锁随句柄释放，持有者被强杀后新写者可
  立即接管。
- 提交顺序：生成整行 → 写入 → 同步成功 → 才对 CLI 发布该事件。同步失败报 `session_sync_failed`，之后不再发模型
  请求、不再分派工具。
- 命令：`run --session <id> <prompt>` 续跑（`--new-session` 创建）、`inspect <id>`、`list`。不带 `--session` 的 `run`
  仍用内存存储，PLAN-109 的行为逐条不变。
- 恢复：以磁盘上完整、连续、校验有效的前缀为准，不重新分派任何历史调用。悬空的 `tool/call` 配对
  `{"code":"tool_outcome_unknown"}`，已声明但未提交意图的调用配对 `{"code":"tool_not_dispatched"}`，未闭合的 step
  和 turn 以 `failed` / `interrupted` 收尾；重复恢复不追加。
- 诊断可区分：`session_bad_frame`、`session_bad_seq`、`session_bad_version`、`session_workspace_mismatch`、
  `session_busy`、`session_not_found`、`session_exists`、`session_sync_failed`；拒绝时日志字节不变。无尾换行的尾巴
  对 `inspect` 不可见且不改文件，只有持租约的写者会截去。
- 日志服务是手写 Rust（`harness/host/session_service.rs`）：OS 锁、同步、CRC 与帧校验。Auto 源承载记录、恢复选择、
  错误合同、投影与已提交事实，经运行目录内的请求/应答文件调用服务，与 PLAN-109 的平台接缝同类。
- 验收套件 `tests/test_110_session_store.py`（14 个用例）；规范 `docs/specs/modules/harness-session-store.md`
  （SD-01、SD-02），`harness-run-loop.md` 与 `harness-host.md` 补交叉引用，设计 014 §4 记录接缝，路线 M1 行回标。

## 提交

| 提交 | 内容 |
|---|---|
| `fd3e3f3` | 实现：日志服务、磁盘 Store、恢复与停点、`--session` / `--new-session` / `inspect` / `list` |
| `c9149c7` `d928a04` `5b06367` | 验收套件及两项稳健性修正（失败诊断带子进程输出；错过握手时不遗留停住的子进程） |
| `44cb2af` `41e8ec1` | 规范与交叉引用 |
| `7b2e9ac` | 独立终审（仅文档） |

依赖：Auto `auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`、`rustc 1.98.0`。未修改任何依赖仓。

## 验收对照

| AC | 结论 | 证据 |
|---|---|---|
| AC-01 新进程从磁盘事实重建请求并续跑 | 达成 | `test_v01_resume_rebuilds_request_and_sessions_are_independent`：第二个进程捕获到的请求含旧 user、旧 assistant、旧 tool 结果与新输入，序号与 turn 号接着旧会话 |
| AC-02 只读与可写恢复对各类记录给出相应结果 | 达成 | `test_v02_*` 五例与 `test_v05_*`：未来版本、坏 CRC、可解析但错误的整行、序号缝隙、无换行尾巴；每次拒绝都比较文件 SHA-256 |
| AC-03 单写者、工作区绑定、坏写处理 | 达成 | `test_v03_*` 三例：写者持锁时续跑与 `inspect` 均见忙而 `list` 可读；强杀后新写者接管；同步失败后无后续请求与分派 |
| AC-04 三个真实强杀停点 | 达成 | `test_v04_stop_*` 三例：外部计数 0 / 1 / 1，下一请求分别收到未知、未知、已提交的结果，第三个进程不追加 |

独立终审另做 23 项自设场景，含表外四种强杀状态与 24 个并发 `inspect`，全部符合契约。

## 实测

在落地树上（`harness/` 与通过复审的提交逐字节相同）：

| 范围 | 结果 | 执行 |
|---|---|---|
| `python tests/test_110_session_store.py` | 14/14 OK | 5.772 s |
| `python tests/test_109_agent_loop.py` | 21/21 OK | 17.085 s |
| `python tests/test_108_native_harness.py` | 18/18 OK | 1.482 s |

复审连跑 4 轮 `test_110`，最慢用例 1.054 s。机器自始至终有其他计划的构建在跑，没有空窗；用例耗时远低于门限，
负载不改变结论。准备阶段 `python harness/prepare.py` 约 73 s（有负载时到 189 s），不计入用例。

## 已知限制

- 断电持久性不在本计划范围，只验证了进程强制终止。
- `inspect` 接受字符串形式的 `seq` 与 `format`，续跑则拒绝；本项目的写者不会产出这种日志。
- 创建时若头部写坏且没有后续同步，该会话永久不可读；没有注入路径可测。
- 1 MiB 单行上限只有复审的运行时检查，没有验收用例；日志总量没有上限。
- 停点用例有一个罕见抖动：work 阶段约 30 次里有 2 次，子进程在停住之前以退出码 1 结束，stderr 为空。补诊断之后
  work 约 30 次、复审约 170 次均未再现，机制未定位。
- 租约先于内容检查：写者持锁期间，另一个工作区的续跑得到 `session_busy`。
- 同步失败后不再有 `turn/end`，运行以退出 1 和一条 stderr 诊断结束。
