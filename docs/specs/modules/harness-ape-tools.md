# harness ape tools — APE 工具的侧车进程、步快照与有界分派

> **M0 验证原型** · 本文记录旧代交付行为。新版契约按[源码移植设计](../../designs/014-native-harness.md)逐模块建立。

> PLAN-111 定型。
> 本文是 `musk-next` 消费真实 APE 工具的现行契约：`tools.ape` profile 服务、APE 工具
> 侧车进程及其运行目录文件接缝、步快照与分派准入复查、有界执行与预算、结果结算、
> 外部执行计数、验收钩子和准备阶段。事件信封、步骤结算链与取消入口见
> [harness run loop](harness-run-loop.md)；profile 方言与生命周期见
> [harness host](harness-host.md)；磁盘日志与恢复见
> [harness session store](harness-session-store.md)。
> 实现锚点：`harness/ape-host/`（侧车，Cargo）、`harness/src/tools/ape.at`（唯一对接
> 它的 Auto 代码）、`harness/src/host/run.at`（服务选择与配置拒绝）、
> `harness/src/agent/turn.at`（快照、停点、分派）、`harness/host/io_service.rs`
> （侧车的启动与回收）、`harness/prepare.py`（构建与包生成）。

## 组成与位置

| 关注点 | 归属 |
|---|---|
| APE 工具侧车 | `harness/ape-host/`（手写 Rust 的 Cargo 二进制 `musk-ape-tools`，路径依赖 auto-lang 主检出的 `auto-ape`（feature `av`）与 `ace-av-core`，锁文件入库） |
| Auto 对接 | `src/tools/ape.at`：唯一与侧车交换数据的 Auto 代码（请求/答案文件、快照解析、绑定校验、结果契约） |
| profile 服务 | `src/host/run.at`：`tools.ape` 的选择、设置校验与配置拒绝；`src/host/fixture.at` 注册该 provider |
| 驱动接线 | `src/agent/turn.at`：每步快照、验收停点、分派与结算 |
| 宿主壳 | `host/io_service.rs`：首个 APE 请求出现时拉起侧车，进程结束时回收（Windows kill-on-close Job Object；600 s 空闲自退出兜底） |
| 准备阶段 | `harness/prepare.py`：`cargo build --offline --locked` 构建侧车 + `musk-ape-tools prepare` 生成包；`build/provenance.json` 的 `sidecar` 段绑定身份 |

模型侧工具名仍是 `probe`，schema 与第二请求投影不变（见 [run loop](harness-run-loop.md)）。
`tools.probe`（进程内测试实现）与 `tools.ape`（真实 APE 贡献）提供同一个逻辑工具名：
恰好一个服务存在时公布工具，两个都存在是配置拒绝。

### 平台接缝：为什么是独立进程

PLAN-108 的构建链（`auto rust` → `rustc`，无 Cargo、无外部 crate）不能链接 auto-ape
crate。APE 侧因此是一个**独立进程**：侧车链接公开的 `auto-ape`/`ace-av-core`
（与 T-01 探针完全相同的依赖身份和路径钉规则），宿主壳在运行目录出现第一个 APE
请求文件时才拉起它——没有 `tools.ape` 服务的 profile 永远不会启动这个进程。侧车
通过与服务日志同一条接缝交换字节（`MUSK_NEXT_RUN_DIR`，进程启动时 `ape/` 被清空，
与 `http/`、`session/` 同理）：

```text
<run>/ape/<op>.req          请求一行 `op|参数…`，尾换行落盘才算完整
<run>/ape/<op>.ack          `ok …` 或 `err <code>`，发布用临时文件 + 改名
<run>/ape/<op>.body         dispatch 的输入（调用参数原文）
<run>/ape/<op>.out          dispatch 的输出原文（仅结果过限时不存在，见下）
```

操作：`open|<ape-home>`、`install|<pkg-id>|<apepkg>`、`authorize|<pkg-id>`、
`revoke|<pkg-id>`、`select|<selector>`（步快照）、`dispatch|<sel>|<gen>|<digest>`、
`stats`。答案错误码见下文。侧车按目录扫描串行处理请求；它退出于宿主回收（Job
Object 随宿主进程的任何死亡而终止子进程）或 600 s 无请求自退出。

这是上游工具链的接缝（同 109/110 的定性）：Auto→Rust 链路公开 APE 绑定后，应以
直接绑定替换独立进程，本文件的其余部分不变。

## `tools.ape` profile 服务（SD-01）

方言与分层覆盖沿用 [harness host](harness-host.md)。设置：

| 设置 | 含义 | 必需 |
|---|---|---|
| `package` | 期望的包 ID（如 `musk-probe-a`） | 是 |
| `contribution` | 期望的贡献 ID（fixture 均为 `probe`） | 是 |
| `selector` | 选择键（`.musk-probe-a` 等；同一点可并存多个包，靠键区分） | 是 |
| `package_file` | 首次快照时安装的 `.apepkg` 路径；缺省要求包已安装 | 否 |
| `version` | 版本钉；缺省接受任何版本 | 否 |
| `signature` | 签名策略，**唯一允许的值是 `none`**（见"签名策略"） | 是 |

- 缺失必需设置或 `signature` 取值不符 → `bad_tool_config` 退出 2（`id` 为服务 id，
  `field` 为缺失或不符的设置名），turn 不打开。
- `tools.probe` 与 `tools.ape` 同时存在（或多个 `tools.ape`）→
  `tool_provider_conflict` 退出 2（`id=tools`），在步启动之前报告，无请求、无安装、
  无执行。
- 即使 APE 将新安装的包标为已授权（上游 fresh install 即 authorized），Musk 仍要求
  上述显式绑定才会公布工具；快照与绑定不符同样拒绝。

## 步快照（SD-02）

公布 APE 工具时，每个 step 在 `step/start` 之后、`request/prepared` 之前通过
`select` 取得快照：包 ID、贡献 ID、版本、活动代次（generation）、贡献 digest 和
载荷 SHA-256。驱动校验显式绑定：`package_id`/`contribution_id` 必须与 profile 一致
（否则 `tool_binding_mismatch`），钉了 `version` 时版本必须相等（否则
`tool_version_mismatch`）。快照失败（含安装拒绝、未授权）使本步以该码失败——任何
模型请求都不会发出（`requests` 计数不含失败步）。安装阶段错误以 `ape_*` 前缀报告
（`ape_incompatible`、`ape_integrity`、`ape_io`、`ape_not_open` 等）；`install` 的
上游 `Conflict` 若指向本包 id，按"已安装"处理（目录的唯一写者是本侧车）。

## 分派与结算（SD-02）

109 的结算链不变：`tool/call` 提交后才分派，`tool/result` 提交后才进入下一步；
参数在提交前仍由 schema 校验（`bad_tool_args`）。APE 分派把请求
`dispatch|<selector>|<snapshot 代次>|<snapshot digest>` 与参数原文交给侧车，准入在
侧车内部按序复查：

| 码 | 条件（分派准入时重读目录） |
|---|---|
| `tool_revoked` | 快照时已授权、分派时已撤销（上游 `Permission`） |
| `tool_generation_changed` | 活动代次或 digest 与快照不符（撤销再授权、更新等都会推进上游的目录代次） |
| `tool_provider_conflict` | 选择键命中多个贡献（上游 `Conflict`） |
| `tool_not_authorized` | 无已授权贡献（与快照阶段的同名码同义） |
| `tool_bad_payload` | 安装字节未通过公开有界准入（闭包 profile、无导入/全局/init、`str→str` 入口、owner 校验） |

通过准入后执行计数先行落盘（见下节），模块以 fixture 预算执行：fuel 250 000 步、
32 层调用帧、1 MiB slot、250 ms 墙钟（`MUSK_TEST_APE_FUEL` 可覆盖 fuel）。宿主
取消令牌经 `<run>/ctl/cancelled` 观察到时，尚未开始的执行直接以 `tool_cancelled`
返回；执行中的取消被 250 ms 墙钟兜底。结果分类：`Resource` →
`tool_budget_exhausted`；`Trap`/`Error` → `tool_failed`；`Cancelled` →
`tool_cancelled`。

**结算**。`tool_*` 与 `bad_tool_result` 是该调用的唯一结果：驱动提交
`tool/result`，内容为 `{"code":"<码>"}`，step 正常完成，turn 继续——模型历史只反映
这一个结果，从不出现部分结果。只有侧车不可达（`ape_unavailable`）或快照损坏
（`ape_bad_snapshot`）才算基础设施失败：turn 以该码失败退出 1。`dispatches` 计数
所有经分派路径结算的调用，包括以命名码结算的调用。

**结果契约**。输出必须是 JSON 对象且含字符串 `text` 成员，字节上限 64 KiB。超限
在侧车按字节拒绝（`bad_tool_result`），输出文件不产生——Auto 运行时的文件读取以
65536 字节为界，超限字节本来就不能过这条接缝；驱动再对收到的输出复查长度与形状。

## 执行计数与签名策略

每次通过准入的执行开始时，侧车把 `<ape-home>/executions/<pkg-id>.count` 读改写并
同步（`ape-home` 即 `<home>/ape`，与上游目录共存）。计数是外部事实：分派准入拒绝
不增加计数；计数随进程死亡存续，是验收与恢复的证据（`stats` 操作可在线读取）。

签名策略由 profile 显式选择，而当前唯一实现的策略是 `none`：fixture 是本地开发
包，**上游 `sideload` 不做密码学签名验证**；完整性由包内条目摘要（`.apepkg` 头部
逐条 SHA-256，损坏即 `ape_integrity`）、贡献 digest 和执行前的 ABC owner 深校验
构成。未来的签名策略在上游信任配置（`trust.json`）之上另立切片，届时扩展本设置
的允许值。

## 验收钩子

PLAN-110 风格，均为环境变量，测试之外不设置：

| 变量 | 效果 |
|---|---|
| `MUSK_TEST_STOP=before-ape-dispatch` | 驱动在步快照之后、模型请求之前发布握手并停车：`{"point","snapshot"}` 写入 `MUSK_TEST_HANDSHAKE` 路径，等待 `<路径>.release` 出现或进程被杀。测试可先经运行目录直接写 `revoke|<pkg>` 请求或 `ctl/cancel` 再放行 |
| `MUSK_TEST_STOP=after-ape-commit` | 同上，但在 `tool/call` 提交之后、分派之前：强杀后恢复把该调用收口为 `tool_outcome_unknown`，绝不重跑 |
| `MUSK_TEST_APE_FUEL=<n>` | 覆盖 fixture fuel，使真实已准入的字节在真实 AV 路径上耗尽预算 |
| `MUSK_TEST_APE_RESULT=oversized` / `badjson` | 执行后的真实输出被改写为超限/不符合 schema，让 `bad_tool_result` 在真实路径可观察 |

其余 `MUSK_TEST_*`（`MUSK_TEST_FAIL_SYNC`、110 的三个磁盘停点）只作用于
`tools.probe` 路径，行为不变。

## 准备阶段与恢复

`python harness/prepare.py` 的显式阶段新增两步：`cargo build --offline --locked
--manifest-path harness/ape-host/Cargo.toml --target-dir
D:/autostack/plan-artifacts/plan-111/target`（目标目录与包目录都在仓库外的 scratch，
无构建产物入库），以及 `musk-ape-tools prepare --out
D:/autostack/plan-artifacts/plan-111/ape-packages`。后者生成 A/B 两包
（`musk-probe-a`→`{"text":"M1-A"}`、`musk-probe-b`→`{"text":"M1-B"}`，输入恒为
`{"text":"你好"}`）与三个负控包（wrong-version、wrong-host、corrupt——分别用于
版本钉、`ape_incompatible`、`ape_integrity`），执行冒烟（A/B 真实执行、损坏包被
具名拒绝）后把包哈希、侧车二进制 SHA-256 与上游 auto-lang 提交、`crates/` 脏状态
写入 `ape-tools.json`；provenance 的 `sidecar` 段复制这份身份。验收套件拒绝缺失或
陈旧的准备。日常测试从不构建。

恢复语义全部沿用 [session store](harness-session-store.md)：历史绝不重跑。APE 特有
的两点是 110 停点的对应物——`after-ape-commit` 强杀后，已提交调用以
`tool_outcome_unknown` 收口且执行计数不变；`before-ape-dispatch` 强杀后 turn 以
`interrupted` 收口且无任何工具事件。执行计数在磁盘上，恢复进程读到的是真实累计。

## 命令与验收

命令与退出码不变（见 [run loop](harness-run-loop.md) 与
[session store](harness-session-store.md)）；新增配置拒绝 `tool_provider_conflict`
与 `bad_tool_config` 同为退出 2。验收套件 `tests/test_111_ape_tools.py`（不构建，
逐例计时 ≤10 s）映射：V-01 换绑 A/B 比较 schema、执行计数与第二请求；V-02 各拒绝
阶段与执行计数 0、握手撤权/取消；V-03 真实路径上的预算、超限与非conforming 结算、
重复 call id 与代次变化；V-04 新进程两次请求、退出、续跑与强杀收口；
`tests/measure_111_closure.py --selfcheck` 是 V-05 的日常有界部分（fixture 生成与
校验），五样本测量由该入口独立运行（150 个已结算无工具轮次、1050 条历史事件、
首次事件、进程树峰值工作集、产物与依赖字节、`inspect` 恢复耗时、OS 缓存条件，
DSH/Pi 对照缺口在输出中明示）。

## 已知限制

- 侧车单线程串行处理请求；一次分派约毫秒级（1 ms 轮询接缝）。
- 文本入口的源码 profile 只接受单 return 体（上游 `ac.runtime.text/v1` 能力面），
  因此没有"循环耗尽预算"的插件；预算耗尽用宿主自有 fuel 覆盖在真实字节上观察。
- `install` 对上游 `Conflict` 的"已安装"解释依赖目录唯一写者是本侧车；多进程写同
  一 APE home 未定义。
- 上游的代次是目录修订计数：撤销/授权/更新都会推进，`tool_generation_changed`
  据此判定；快照跨步不缓存，每步重取。
- 真实供应商凭据、签名市场、热替换与多包生态留待 M2/M3。
- 上游 master 处于移动中：每次 prepare 的 provenance/`ape-tools.json` 记录实际
  消费的提交与 `crates/` 脏状态，测试以该运行时记录为准。
