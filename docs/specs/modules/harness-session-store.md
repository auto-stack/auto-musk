# harness session store — 磁盘会话日志、写租约与恢复

> **M0 验证原型** · 本文记录旧代交付行为。新版契约按[源码移植设计](../../designs/014-native-harness.md)逐模块建立。

> PLAN-110 定型。本文是
> `musk-next` 会话磁盘事实的现行契约：v1 日志格式与帧校验、会话级租约、追加顺序与同步失败、
> 尾部规则、中断恢复语义、`run`/`inspect`/`list` 三个命令与退出码，以及会话服务的平台接缝。
> 内存实验存储与事件信封见 [harness run loop](harness-run-loop.md)；宿主生命周期见
> [harness host](harness-host.md)。
> 实现锚点：`harness/host/session_service.rs`（手写 Rust）、`harness/src/session/{memory,disk}.at`、
> `harness/src/agent/turn.at`（恢复与停点）、`harness/src/host/run.at`、`harness/src/main.at`。

## 组成与位置

| 关注点 | 归属 |
|---|---|
| 命令与存储选择 | `src/main.at`（`--session`/`--new-session`、`inspect`、`list` 与 id 校验）、`src/host/run.at`（打开会话、映射退出码） |
| 会话存储 | `src/session/memory.at`：同一个 `Store` 的磁盘字段、提交边界、续跑装载、恢复事件 |
| 日志服务 | `host/session_service.rs`（手写 Rust）：帧与 CRC-32C、OS 租约、写 + 同步、外部效果计数、停点握手、`list` 的只读头部 |
| Auto 桥 | `src/session/disk.at`：唯一与日志服务交换数据的 Auto 代码（文件协议与答案解析） |
| 驱动接线 | `src/agent/turn.at`：分派路径上的三个停点、同步失败后的停止规则 |

默认（无 `--session`）仍是内存实验存储，PLAN-109 的全部行为与验收不变。

### 平台接缝：为什么是文件

与 PLAN-109 的宿主 I/O 服务同一条接缝：该构建链（`auto rust` → `rustc`，无 Cargo、无外部
crate）上的 Auto 源没有文件锁、同步与 CRC，用户源的内联 Rust 也不被 profile 接受。锁、
同步、校验和与文件 I/O 由手写 Rust 的会话服务承载，Auto 驱动通过运行目录里的请求/答案
文件与它交换字节（`MUSK_NEXT_RUN_DIR`）：

```text
<run>/session/<op>.req, <op>.ack   一次操作及其答案；`append` 另有 <op>.body
<run>/session/hist/<seq>           `open` 后发布的已提交事件 <seq>（信封原文）
<run>/session/last_read            最近一次已答复操作读取的日志字节数（inspect/list）
```

- 请求是一行 `op|参数…`，其尾换行落盘后才算完整；`stop` 不写答案。
- 答案是 `ok …` 或 `err <code>`（`list` 直接回答 JSON 数组）。
- 进程启动时清空 `session/`（与 `http/` 同理）：调用方移交的目录里上一次运行的请求永不重发。
- Auto→Rust 链路公开文件锁、同步与 CRC 后，应以直接绑定替换该接缝。

## v1 日志格式（SD-01）

每个会话位于 `<home>/sessions/<id>/`，同目录两个稳定文件：`journal.jsonl` 与 `journal.lock`。

- **会话 ID**：非空、不超过 64 个字符的 ASCII 字母、数字、`_` 和 `-`；其余一律 `bad_args`
  （退出 2，`field=--session`，`inspect` 的位置参数用 `field=session`）。路径分隔符与逃逸
  因字符集被拒绝。
- **工作区身份**：进程当前目录的规范化路径（Windows 下为 `\\?\` 前缀的规范形式）。头部
  与其比较；`list` 只报告本工作区的会话。
- **帧**：每行一个 `{"body":<原始 JSON>,"crc32c":"八位小写十六进制"}\n`。CRC-32C
  （Castagnoli，反射，init/xor `FFFFFFFF`）针对 `body` 的原始 UTF-8 字节；读取端按原始
  字节校验，不重新序列化。首帧的 body 是
  `{"kind":"header","format":1,"session_id":"<id>","workspace_id":"<规范 cwd>"}`，其后是
  PLAN-109 的已提交事件信封。Plan 里的示例行 CRC `7b214188` 经独立实现复核正确。
- **单行上限 1 MiB**，超限直接拒绝（`session_bad_frame`）。
- 头部 `format` ≠ 1 或信封 `v` ≠ 1 → `session_bad_version`；完整行 CRC 错或 JSON 非法、
  缺失必需成员 → `session_bad_frame`；`seq` 间断（含重复与乱序）→ `session_bad_seq`；
  工作区不符 → `session_workspace_mismatch`；头部 `session_id` 与目录名不符 →
  `session_bad_frame`。

## 租约（SD-02）

写锁与完整读锁由 OS 维护在稳定的 `journal.lock` 上：写者非阻塞独占，`inspect` 非阻塞共享，
冲突即 `session_busy`；`list` 不取锁。锁随句柄存活——进程被杀即释放，不删除锁文件、不等待
超时。打开日志与最终校验都在锁的生命周期内；租约检查先于内容检查，所以写者活动期间的
工作区不符同样表现为 `session_busy`，只有在写者退出后 foreign 工作区才得到
`session_workspace_mismatch`。一个进程至多持有一个会话。

新会话（`--new-session`）持独占租约初始化头部，只有头部写入并同步后才确认创建；已存在则
`session_exists`。`resume` 在共享/独占检查之后装载。

## 追加顺序与同步失败（SD-02）

提交顺序固定为：生成完整行及换行 → 写入 → `sync_all` 成功 → 才向调用方确认该 committed
事件（打印到 stdout）。依赖该事件的模型请求或工具分派同样受此顺序约束。

- 同步失败回答 `session_sync_failed`：该事件不确认、不打印，存储层此后把本进程的提交闩锁
  为失败——后续 commit 一律空操作；驱动在每个通向模型请求或工具分派的提交之后检查该闩锁
  并以退出 1 停止，**不再发出请求、不再分派工具，也不可能有 `turn/end`**（含退出码：存储
  失败优先于 cancelled/failed 终态）。stderr 恰好一行 `{"code":"session_sync_failed",…}`。
- 新进程恢复以磁盘上完整、连续、校验有效的前缀为准——包括进程终止前已写入但未向上层确认
  的完整行（字节已落盘、序号连续即恢复证据）。
- 注入钩子 `MUSK_TEST_FAIL_SYNC=<n>` 使本进程第 n 次追加写入字节但失败同步，用于验收。

## 尾部规则（SD-02）

无终止换行的尾行是不完整帧：

- `inspect`（共享租约）不改文件，返回已有的合法前缀。
- 写恢复（独占租约）将尾行截去并同步，然后按截短后的日志继续。
- 拒绝类诊断（坏帧、坏序号、坏版本、工作区不符）前后日志字节不变。

## `inspect` 与 `list`

- `musk-next --home <dir> inspect <id>`：持共享租约读取完整历史，stdout 每行一个已提交事件
  信封（合法前缀）。写者活动期间 `session_busy`。
- `musk-next --home <dir> list`：不取锁，只读每个日志的第一帧；首帧是完整有效头部的会话
  以 `{"session_id","workspace_id"}` 进入 JSON 数组。后续行损坏不影响 `list`，同一会话的
  `inspect` 则报 `session_bad_frame`。`list` 读取的只是头部行，`inspect` 读取整个日志——
  差别记录在 `session/last_read`。

## 恢复语义（SD-02）

恢复沿已提交事件走一遍，**绝不重新分派历史调用**；只有最后一个 `turn/start` 没有对应
`turn/end` 时才追加事件（干净结束的日志一个恢复事件都没有，重复恢复幂等）：

1. 已提交 `tool/call` 无配对 `tool/result` → 追加
   `{"call_id":…,"name":…,"content":"{\"code\":\"tool_outcome_unknown\"}"}`。
2. `assistant/message.tool_calls` 声明、但没有 `tool/call` 也没有结果的调用 → 追加
   `content":"{\"code\":\"tool_not_dispatched\"}"`。
3. 开着的 step（该 turn 最后一个 `step/start` 无 `step/end`）→ 追加 `step/end`
   `{"outcome":"failed","code":"interrupted"}`。
4. 开着的 turn → 追加 `turn/end`
   `{"outcome":"failed","code":"interrupted","requests":<该 turn 的 request/prepared 数>,"dispatches":<该 turn 的 tool/call 数>}`。

恢复事件取得后续 seq 并照常打印；显式提交下一输入后才开始新 turn（turn 号 = 日志中最后的
turn 号 + 1）。配对按 turn/step/call_id；assistant 声明的扫描按我们的序列化形状
`{"id":…,"type":"function","function":{"name":…,…}}` 以 `find` 进行。

## 三个强杀停点（V-04）

磁盘会话的工具分派路径（内存存储保持 PLAN-109 的进程内 `execute`）：提交 `tool/call` 后，
宿主服务的 fixture 工具把外部效果计数写入 `<home>/sessions/<id>/effects/<turn>.<step>.<call_id>`
并同步后才回答 `{"text":"M1-A"}`。`MUSK_TEST_STOP` 使驱动在三个命名点通过
`MUSK_TEST_HANDSHAKE` 发布握手（`{"point","count","last_seq","pid"}`）并停车等待强杀。
本节停点只作用于 `tools.probe` 路径；真实 APE 工具有自己的两个停点与外部执行计数
（`before-ape-dispatch`、`after-ape-commit`），见 [harness ape tools](harness-ape-tools.md)，
恢复语义与下文的收口规则一致。

| 停点 | 握手判据 | 恢复判据 |
|---|---|---|
| `before-dispatch` | 效果计数 0，`last_seq`=tool/call 的 seq | 结果 `{"code":"tool_outcome_unknown"}`，计数仍 0 |
| `after-effect` | 计数已写并同步为 1，`last_seq` 同上 | 结果 `{"code":"tool_outcome_unknown"}`，计数仍 1 |
| `after-result-sync` | `tool/result` 已追加同步（`last_seq`=其 seq）但未打印 | 沿用 `{"text":"M1-A"}`，计数仍 1 |

恢复后的下一请求里，tool 消息内容分别如上表；外部计数不因恢复增加；第二次恢复不再追加
旧调用的任何事件。

## 命令与退出码

```text
musk-next --home <dir> --profile <name> run [--json] [--max-steps <n>] [--session <id> [--new-session]] <prompt>
musk-next --home <dir> inspect <id>
musk-next --home <dir> list
```

- 无 `--session`：内存存储，PLAN-109 契约不变。`--session <id>` 续跑本工作区已存在的会话
  （缺失 `session_not_found`）；`--session <id> --new-session` 创建（已存在 `session_exists`）。
  `--new-session` 不能脱离 `--session`。`inspect`/`list` 不需要 profile。
- 退出码：**0** 成功；**2** 用法/输入/配置失败（`bad_args`、`bad_input` 等，会话不打开）；
  **1** 存储或会话拒绝（`session_not_found`、`session_exists`、`session_busy`、
  `session_io_failed`、`session_bad_frame`、`session_bad_seq`、`session_bad_version`、
  `session_workspace_mismatch`、`session_sync_failed`）与提供方/协议失败——stderr 恰好一行
  诊断 JSON（`id` 为会话 id）；**130** 取消。会话拒绝发生在 `host.ready` 之后、任何模型
  请求之前。
- `run --session` 的存储拒绝不打开 turn；`inspect` 对损坏日志不改字节地拒绝；
  `list` 对空 home 回答 `[]`。

## 已知限制

- 会话服务按序处理请求文件（与 HTTP 分片同一个 watcher 线程）；一次提交约毫秒级。
- 恢复对 assistant 声明的扫描不解码 `\uXXXX` 转义（我们的序列化器不产生它）；
  `list` 的头部校验包含工作区身份，跨工作区会话不进入列表。
- `inspect` 的 `last_read` 按文件字节数计，含未完整尾行；`list` 只含各日志头部行。
- 断电耐久（`sync_all` 之后断电是否保住字节）是发布平台文件系统层面的另项验证；
  本切片用进程强杀证明到同步为止的顺序。
- 内存存储没有磁盘持久化；`--session` 与内存事件流不能混用。
