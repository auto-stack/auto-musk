# harness run loop — 原生 Agent 循环与流式模型接口

> **M0 验证原型** · 本文记录旧代交付行为。新版契约按[源码移植设计](../../designs/014-native-harness.md)逐模块建立。

> PLAN-109 定型。本文是 `musk-next run`
> 的现行契约：命令与退出码、CLI 事件信封、流式模型协议子集、步骤与工具结算、请求投影、
> 取消和失败终态，以及宿主 I/O 服务这一平台接缝。启动、profile 方言与生命周期见
> [harness host](harness-host.md)；磁盘会话日志、写租约与恢复见
> [harness session store](harness-session-store.md)；真实 APE 工具的分派边界由
> PLAN-111 定型，见 [harness ape tools](harness-ape-tools.md)。
> 实现锚点：`harness/src/agent/turn.at`、`harness/src/model/{wire,stream,provider}.at`、
> `harness/src/session/memory.at`、`harness/src/tools/{probe,ape}.at`、
> `harness/src/host/{run,bridge}.at`、`harness/host/io_service.rs`。

## 组成与位置

| 关注点 | 归属 |
|---|---|
| 命令解析与生命周期 | `src/main.at`（`run` 的参数）、`src/host/run.at`（在 108 的生命周期之间运行一个 turn）、`src/host/fixture.at`（`start_all`/`stop_all` 拆分，`start --once` 行为不变） |
| 默认循环 | `src/agent/turn.at`：冻结请求、流式读取一次尝试、结算 assistant、串行工具、限额与终态 |
| 模型协议 | `src/model/wire.at`（JSON 读取器与 chat-completion 分片形状）、`src/model/stream.at`（SSE 字节切分与累加器）、`src/model/provider.at`（脚本化与 HTTP 两个提供方） |
| 内存会话 | `src/session/memory.at`：已提交事件表、信封、发布边界、请求投影 |
| 测试工具 | `src/tools/probe.at`：schema、参数校验与固定结果 |
| 宿主 I/O 服务 | `host/io_service.rs`（手写 Rust）：loopback HTTP、取消令牌、控制台控制信号；`src/host/bridge.at` 是唯一与它交换数据的 Auto 代码。会话日志服务（`host/session_service.rs`）同属这条接缝，见 [harness session store](harness-session-store.md) |

循环、协议、事件和全部已提交事实都在 Auto 源。Rust 只承载这条构建链上 Auto 源够不着的
平台 I/O。

### 平台接缝：为什么是文件

PLAN-108 的构建链（`auto rust` → `rustc`，无 Cargo、无外部 crate）给 Auto 源的能力是文件、
环境、时钟、控制台和基础 JSON。实测该链上 `std.net` 为 `module-missing`、`std.http` 为
`module-symbol` 缺失，没有线程、异步、文件锁与同步，用户源里的内联 Rust 也不被 profile
接受（记录于 Plan 109 §9 的 T-01）。设计 014 允许 Rust 承载 HTTP I/O，所以 `run` 由宿主壳
提供 I/O 服务，Auto 驱动通过**运行目录**里的文件与它交换字节：

```text
<run>/http/<id>.body, <id>.req   一次请求：先写请求体，再写标记（首行 URL）
<run>/http/<id>.<k>.chunk        一次 socket 读取的字节，十六进制文本，每次发布不超过 128 字节
<run>/http/<id>.error            非 2xx：`status:<code>`
<run>/http/<id>.end              流结束原因：eof | cancelled | io | refused | bad_request | status
<run>/http/<id>.close            Auto 提前释放连接
<run>/ctl/cancel                 取消控制入口（验收夹具或调用方写入）
<run>/ctl/cancelled              共享取消令牌被观察到之后由宿主写出
```

- 服务只连 loopback 的 `http://`，不携带凭据。
- 发布用“临时文件 + 改名”，Auto 只按最终名读取，因此读到的都是完整文件。
- 每次轮询开头清空上一批字节；没有新分片的轮询不会把旧分片再交给协议层。
- 进程启动时清空 `http/`：交给本进程的运行目录若留有上次的请求，不会被重发。
- 运行目录默认是进程私有临时目录（退出时删除），通过 `MUSK_NEXT_RUN_DIR` 交给 Auto。
  调用方预先设置该变量即接管目录（退出时保留），验收用它放置取消控制入口。

这是上游工具链的契约缺口：Auto→Rust 链路公开 socket、线程、锁与同步后，应以直接绑定
替换文件接缝，本文件的其余部分不变。

## 命令

```text
musk-next --home <dir> --profile <name> [--overlay <file>] run [--json] [--max-steps <n>] [--session <id> [--new-session]] <prompt>
```

- 全局选项在子命令之前。`run` 之后只接受 `--json`、`--max-steps <n>`、`--session <id>`、
  `--new-session` 和恰好一个位置参数（用户输入）；输出恒为 JSONL，`--json` 是显式形式。
  其他一律 `bad_args`（退出 2，`field` 为出错的选项或 `prompt`）。`--max-steps` 必须是无
  前导零的正十进制整数。
- `--session <id>`（PLAN-110）把本 turn 换到磁盘会话日志上运行：`--new-session` 创建新会话
  （已存在则 `session_exists`），否则续跑本工作区已存在的会话（缺失 `session_not_found`）。
  会话 id、租约、格式拒绝与存储退出码见 [harness session store](harness-session-store.md)。
- 退出码：**0** 有效运行完成；**2** 输入或配置失败；**1** 提供方、协议或预算失败，以及
  服务启动失败和存储/会话拒绝（`session_sync_failed` 等）；**130** 取消；**3** 资源计数
  未归零；**70** Auto trap；**71** Auto 入口线程 panic。
- stdout 每行一个 JSON 事件，诊断只走 stderr。输入或配置失败时 stdout 为空。

**输入与配置失败（退出 2，不打开 turn，模型请求数为 0）**

| 诊断 | 条件 |
|---|---|
| `bad_input` | 用户输入全是空白（`field=prompt`） |
| `missing_run_service` | 没有 `model.script`/`model.http` 提供方（`id=model`），或没有 `session.memory`（`id=session`） |
| `duplicate_run_service` | 多个模型提供方或多个 `session.memory` |

提供方按 provider 选择；`tools.probe` 服务存在时才公布工具。`model.*` 的设置：

| 设置 | 含义 | 缺省 |
|---|---|---|
| `url` | `model.http` 的 `POST` 端点 | — |
| `script_dir` | `model.script` 的回放目录，第 n 次请求读 `step-<n>.sse.hex` | — |
| `model` | 请求体里的模型名 | `fixture-model` |
| `system_prompt` | 系统提示；非空时作为首条 `system` 消息 | 空 |
| `max_steps` | 每个 turn 的步数上限 | 8；命令行 `--max-steps` 覆盖 |

**生命周期**。`run` 用 108 的生命周期：按准入的依赖序准备全部服务，写 `host.ready`，
运行 turn，逆序释放，写 `host.closed`；准备失败、资源计数与退出码同 `start --once`。
注册的提供者除 `test.service` 外增加 `session.memory`、`tools.probe`、`tools.ape`、
`model.script`、`model.http`。

## 事件信封（SD-01）

```json
{"v":1,"seq":7,"event":"tool/result","turn":1,"step":1,"data":{"call_id":"call-1","name":"probe","content":"{\"text\":\"M1-A\"}"}}
```

- 信封为 `{v,seq,event,turn,step,data}`。已提交事件的 `seq` 从 1 单调递增、无空洞；没有
  step 的 turn 级事件（`turn/start`、`user/message`、`turn/end`）用 `"step":null`。
- 实时分片是 `assistant/delta`，`"seq":null`，永不进入会话：文本片 `{"text":…}`，工具参数片
  `{"call_id":…,"arguments_delta":…}`。它们只用于即时渲染；失败或取消的部分流不留下任何
  已提交的 assistant 消息或工具结果。
- **发布边界**：事件先进入会话（PLAN-110 起为写入并同步成功），之后才写到 stdout。
  CLI 上看到的一条已提交事件一定在会话里。
- 一次成功的工具步骤按下列顺序产生 13 条已提交事件：

```text
turn/start → user/message → step/start → request/prepared
→ assistant/message → tool/call → tool/result → step/end
→ step/start → request/prepared → assistant/message → step/end → turn/end
```

| 事件 | `data` |
|---|---|
| `turn/start` | `{}` |
| `user/message` | `{"content":<输入>}` |
| `step/start` | `{}` |
| `request/prepared` | `provider`、`model`、`history_seq`（此前最后一条已提交事件的 seq）、`system_prompt`、`tools`、`request`（实际发出的请求体字符串） |
| `assistant/message` | `{"content":<文本或 null>,"tool_calls":[{"id","type":"function","function":{"name","arguments"}}]}` |
| `tool/call` | `{"call_id","name","arguments"}`（调用意图，提交后才分派） |
| `tool/result` | `{"call_id","name","content"}` |
| `step/end` | `{"outcome":"completed"}` 或 `{"outcome":"failed","code":…}` / `{"outcome":"cancelled","code":"cancelled"}` |
| `turn/end` | `{"outcome","code"?, "requests","dispatches"}`；`code` 仅在 failed/cancelled 时出现 |

调用身份是同一会话内的 `turn/step/call_id`。

## 模型协议（SD-01）

唯一的生产目标协议是一份明确的 OpenAI-compatible streaming 子集。首个请求为
`model:"fixture-model"`、`messages:[{"role":"user","content":"问候"}]`、`stream:true`，有工具时
带 `tools`。

**SSE 摄取**。只在完整事件（空行为边界）上解码 UTF-8 和 JSON：字节在多字节字符内部、
CR 与 LF 之间或参数分片边界被拆开发送时先重组。LF 与 CRLF 都是行结束，单独的 CR 是数据；
连续 `data:` 行以换行拼接；`:` 注释行和其他字段不产生模型事件。

**分片归并**。单 choice（`index:0`）。工具分片按 `index` 归并：首片必须带非空 `id` 和
`function.name`，后续可省略或重复相同值；`arguments` 依序拼接。正常完成须先收到
`finish_reason` 为 `"stop"` 或 `"tool_calls"`，随后收到 `[DONE]`。

**失败代码**（`step/end` 与 `turn/end` 的 `code`，退出 1；后续分派次数为 0）：

| 代码 | 条件 |
|---|---|
| `bad_stream_frame` | 非法 JSON、无效 UTF-8、空或多个 choice、choice `index` 非 0、分片缺 `index`/首片身份、与已归并身份冲突、`type` 非 `function`、finish 与 `[DONE]` 之间还有数据帧（`[DONE]` 之后的字节不属于流，忽略）、`tool_calls` 与 `finish_reason` 不一致 |
| `duplicate_tool_call_id` | 不同 `index` 使用同一 ID |
| `bad_tool_args` | 拼接后的参数不是合法 JSON 对象；或不符合工具 schema；此时 assistant 消息已提交，调用不分派 |
| `unsupported_finish_reason` | 其他 `finish_reason` |
| `stream_truncated` | 未收到 finish + `[DONE]` 就到 EOF（即使工具参数已完整） |
| `output_limit` | 超出下列字节上限 |
| `unknown_tool` | assistant 声明了未公布的工具（assistant 消息已提交，不分派） |
| `step_limit` | 结算完当前 step 后已达步数上限，下一请求被拦截；不打开新的 step |
| `http_error` | 非 2xx 响应 |
| `stream_io_error` | 连接中断或读写出错；chunked 分帧畸形（大小行非法、超过 4 MiB 的块、块尾不是 CRLF） |
| `connect_failed`、`bad_url` | 连接被拒；URL 不是 loopback `http://` |
| `script_exhausted`、`script_unreadable` | 脚本化提供方缺少该步的回放文件；文件不是十六进制 |

**字节上限**（均 `output_limit`）。运行时按字符索引文本，不重算载荷字节，所以累计上限
按携带相应内容的 SSE 事件的 `data` 字节数计，是保守值：

| 上限 | 范围 | 计量 |
|---|---|---|
| 单个 SSE 事件 | 64 KiB | 一个事件的全部 `data` 行 |
| 工具调用 | 64 KiB / 请求 | 所有带 `tool_calls` 的事件 |
| assistant 文本 | 256 KiB / 请求 | 所有带 `content` 的事件 |

超限在字节层判定：超出的事件不保留、不解析，只报告 `output_limit`。

## 步骤、结算与投影（SD-02）

1. **冻结**。一个 step 在发送请求前持有不可变的提供方、模型、工具 schema 和历史位置，
   并以 `request/prepared` 提交足以重建请求的事实。
2. **一次尝试**。每 step 一次模型请求；失败或取消以明确终态结束，不重试。
3. **结算**。完整的 assistant 消息在流正常结束后才提交。没有工具调用即 turn 完成；有
   工具调用则逐个串行处理：提交 `tool/call` → 分派 → 提交 `tool/result`，然后进入下一 step。
4. **分派前校验**。参数不是合法 JSON 对象时流即失败；不符合 schema 或工具未公布时，
   assistant 消息照实提交，调用不分派。
5. **投影**。模型请求只从已提交事件重建：`user/message` → user，`assistant/message` →
   assistant（有工具调用且无文本时 `content:null`），`tool/result` → tool。实时分片和失败
   的部分流不进入任何请求。
6. **限额**。`max_steps` 缺省 8。到达上限时不再发请求，turn 以 `step_limit` 结束。

工具 `probe` 的 schema 为 `{"type":"object","properties":{"text":{"type":"string"}},
"required":["text"],"additionalProperties":false}`，合法调用返回 `{"text":"M1-A"}`。
实现有两个可互换的提供方：宿主内的测试实现（`tools.probe`，本文契约）与真实 APE
贡献（`tools.ape`，步快照、分派准入复查与有界执行见
[harness ape tools](harness-ape-tools.md)）；结算链与投影对两者一致，APE 分派的
工具级失败结算为该调用的唯一结果内容 `{"code":"<码>"}`。

## 取消（SD-02）

一个取消令牌服务两个入口：**控制台控制信号**（Ctrl-C、Ctrl-Break、关闭，宿主安装处理器并
保持进程存活）和**控制入口** `<run>/ctl/cancel`。宿主观察到任一入口后写出
`ctl/cancelled` 并释放所有打开的连接；驱动在每个边界轮询同一标记。

- 驱动检查令牌的边界：每个 step 开始前、模型流的每次传输轮询、每次 `tool/call` 提交前。
- 已提交的 `tool/call` 在同一进程内一定执行并得到结果；令牌不会把它留在未结算状态。
- 取消的终态：`step/end` 与 `turn/end` 为 `outcome=cancelled`，退出 130；已打开的 turn
  一定产生 `turn/end`。连接在触发后释放，迟到的帧不推进任何状态。
- 控制台信号入口只做了代码走查，没有运行时用例；验收使用控制入口（外部投递控制台事件
  不稳定）。

## 运行时策略

由宿主壳设定，均可被调用方的环境变量覆盖：

| 项 | 取值 | 原因 |
|---|---|---|
| `A2X_RT_BUDGET` | 未设置时为 2^30 工作单元 | 运行时缺省约 400 万次调用，是为不可信回调定的；合法的 256 KiB 文本会先撞预算而不是 `output_limit`。harness 以自己的显式输出上限约束工作量 |
| Auto 入口线程栈 | 64 MiB | 生成的代码与标准库的若干文本操作按元素递归且帧很大；缺省 1 MiB 主线程栈在约一千个带转义的字符处溢出 |
| Windows 定时器分辨率 | 运行期间 1 ms | 驱动以 1 ms 睡眠轮询发布文件 |

## 已知限制

- **长文本是二次成本**。该运行时的 `char_at` 是顺序扫描，`split`、标准 `json_str` 同样是
  每段线性；本实现已把长字符串的切片、无转义字面量和 JSON 转义改为按段 `find` 的线性
  路径，但**带转义的长字面量**仍逐字符解码：4 000 字符约 0.7 s，20 000 字符约 14 s。
  256 KiB 的文本上限本身约 3–4 s 判定。上游提供按元素的线性遍历后应替换这些路径。
- 传输每个分片是一次文件发布，约 1 ms；128 字节的分片大小是发布次数与十六进制解码
  成本之间的折中。
- 只有 loopback HTTP/1.1（identity 与 chunked），没有 TLS、代理、重试和真实供应商验收。
  chunked 的 trailer 被丢弃；流在终止块之前断开时，已读到的块内字节照常交给协议层。
- 对端连上后既不发字节也不断开时没有读取期限：驱动会一直等待，直到调用方取消。
- 调用方接管运行目录时，目录里残留的 `ctl/cancel` 会让新进程立即取消；`http/` 在启动时清空，
  `ctl/` 归调用方所有。
- 模型凭据与真实模型质量留待 M2。

## 与 PLAN-108 的关系

`inspect-config` 与 `start --once` 的行为、诊断和事件逐条不变；PLAN-108 的验收套件
（`tests/test_108_native_harness.py`）继续在同一个产物上通过。新增验收套件
`tests/test_109_agent_loop.py` 只消费 `harness/prepare.py` 绑定的产物与
`harness/fixtures/plan109/` 的版本化 fixture（`step-1.sse`、`step-2.sse` 及其十六进制副本，
准备入口校验两者一致）。PLAN-110 的磁盘会话验收套件
`tests/test_110_session_store.py` 消费同一产物，契约见
[harness session store](harness-session-store.md)。
