# PLAN-109 交付报告 · 原生 Agent 循环与流式模型接口

> 2026-12-11。[Plan](../plans/archived/pre-dsh/109-native-harness-agent-loop.md) · [复审记录](../reviews/109-native-harness-agent-loop.md) ·
> 现行契约 [harness run loop](../specs/modules/harness-run-loop.md) · [设计 014](../designs/014-native-harness.md) ·
> [路线 M1](../roadmaps/native-harness.md)

## 交付范围

- `musk-next run [--json] [--max-steps <n>] <prompt>`：在一个 turn 内准备请求、流式读取、结算 assistant
  消息、串行执行工具，并从已提交事件重建下一请求。循环、SSE 解析、事件信封、投影和已提交事实全部在
  Auto 源（`src/agent/turn.at`、`src/model/{wire,stream,provider}.at`、`src/session/memory.at`、
  `src/tools/probe.at`、`src/host/{run,bridge}.at`）。
- 两个模型提供方共用同一契约：脚本化回放（`harness/fixtures/plan109/`，版本化字节及十六进制副本）与
  loopback HTTP/SSE。
- 宿主 I/O 服务 `host/io_service.rs`（手写 Rust）：loopback HTTP/1.1（identity 与 chunked）、共享取消令牌、
  控制台控制信号。Auto 驱动经运行目录内的文件与之交换字节。这是该构建链上 Auto 源没有 socket、线程与
  同步时的平台接缝，登记为上游工具链契约缺口。
- 事件信封 `{v,seq,event,turn,step,data}`，13 条已提交事件的顺序，实时 `assistant/delta` 不入会话；
  失败代码与三档字节上限；取消经控制台信号或 `<run>/ctl/cancel`，退出 130。
- 验收套件 `tests/test_109_agent_loop.py`（21 个用例，只消费准备阶段绑定的产物）；PLAN-108 套件在同一
  产物上继续通过。
- 规范增量 `docs/specs/modules/harness-run-loop.md`（SD-01、SD-02），`harness-host.md` 补 `run` 与注册
  提供者，设计 014 §3 记录平台接缝，路线 M1 行回标。

## 提交

| 提交 | 内容 |
|---|---|
| `62e1bdb` | 实现：循环、模型协议、内存会话、宿主 I/O 服务、21 个用例中的前 20 个、规范与设计增量 |
| `75a03ab` `a28ac06` `ce2f7cf` | 独立终审与两轮复审（仅文档） |
| `57b3f57` | 修复轮 1：chunked 解码跨读保留状态；等响应头时读超时不再算 I/O 错误；空 `--max-steps` 值拒绝；规范缩句 |
| `ca63aa5` | 修复轮 2：按剩余字节数截取跨读的块；大块用例改为敏感形状；规范补 `stream_io_error`；发布失败重试 |

依赖：Auto `auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`、`rustc 1.98.0`。未修改任何依赖仓。

## 验收对照

| AC | 结论 | 证据 |
|---|---|---|
| AC-01 同一模型契约切换脚本化与 HTTP/SSE | 达成 | `test_v01_same_contract_script_and_http`：同一产物的两个 profile，已提交事实逐条相等 |
| AC-02 第二请求由已结算历史重建 | 达成 | `test_v02_*`：13 条事件顺序与 seq 无空洞；服务端收到的第二请求等于已提交的 `request/prepared`，`messages` 与 Plan 样例语义相等；LF/CRLF、UTF-8 与参数片内拆分、多行 `data`、跨 socket 读的大块（两种编码） |
| AC-03 负控可区分终态、无重复分派 | 达成 | `Negative` 13 例：空输入、非法帧、重复 ID、坏参数、无 DONE 的断流、不支持的 finish reason、三档上限、步数限额、HTTP 错误与拒连、脚本耗尽、未公布工具、配置与用法错误 |
| AC-04 进行中的请求可取消并回收 | 达成 | `test_v04_cancel_releases_the_stream`：外部写入控制入口后退出 130、2 s 内连接释放、迟到帧零提交、无后续请求 |

独立终审另有 29 项自设反例与探针，其中 chunked 跨读一类抓到了套件没有覆盖的缺陷。

## 复审

终审 `needs_fix` → 修复轮 1 → 复审 `needs_fix` → 修复轮 2 → 复审 `pass`（reviewed_commit `f95eadd`，落地为
`ca63aa5`）。两轮修复的核心都是 F-1：宿主 I/O 服务的 chunked 解码按单次 socket 读独立解析，块跨读即丢
字节。第一版修复漏掉块内剩余计数，被复审用“跨读块与后续块粘连”的反例抓回。

## 实测

在落地树上（`harness/` 与通过复审的提交逐字节相同）：

| 范围 | 结果 | 执行 |
|---|---|---|
| `python tests/test_109_agent_loop.py` | 21/21 OK | 17.460 s |
| `python tests/test_108_native_harness.py` | 18/18 OK | 1.397 s |

复审在空窗下连跑 4 轮 `test_109`，最慢用例 `test_v03_output_limit_assistant_text` 3.978–4.230 s；其余用例
不超过约 3.1 s。机器被别的构建占用（总 CPU 约 50–70%）时该用例会到 10.7–12.2 s，属于环境失真，以空窗
复测为准。准备阶段 `python harness/prepare.py` 约 60–180 s，不计入用例。

## 已知限制

- 带转义的长字面量仍逐字符解码：4 000 字符约 0.7 s，20 000 字符约 14 s。上游提供线性遍历后应替换。
- 传输每个分片是一次文件发布，约 1 ms；只有 loopback HTTP/1.1，没有 TLS、代理、重试和真实供应商验收。
- 对端连上后既不发字节也不断开时没有读取期限，驱动一直等到调用方取消。
- 控制台控制信号入口只做了代码走查，没有运行时用例。
- 复审记录在案的非阻塞项：一次未复现的 `stream_truncated`（分片齐全而终态为截断，两方各 50–66 次
  未再现，机制未定位）；文件发布最终失败时仍静默放弃；`.end` 的原因文本相对进程结束有竞态。
- 字节上限按携带相应内容的 SSE 事件的 `data` 字节计，是保守值。
