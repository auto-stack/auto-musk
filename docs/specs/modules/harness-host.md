# harness host — 原生 Harness 启动、profile 与服务生命周期

> **M0 验证原型** · 本文记录旧代交付行为。新版契约按[源码移植设计](../../designs/014-native-harness.md)逐模块建立。

> PLAN-108 定型。本文是
> `musk-next` 开发期命令的现行契约：源包位置、构建入口、profile 文档方言、分层
> 覆盖、准入拒绝、启动/释放时序和与旧版 Musk 的隔离。模型、会话与 APE 工具由
> PLAN-109…111 另立规范。实现锚点：`harness/src/main.at`、`harness/src/profile/*`、
> `harness/src/host/fixture.at`、`harness/host/main.rs`。

## 组成与位置

| 关注点 | 归属 |
|---|---|
| 源包 | `harness/`：`pac.at`、`src/main.at`（入口）、`src/profile/`（文档模型、扫描、组合、准入、JSON）、`src/host/`（fixture 提供者与生命周期） |
| 构建入口 | `python harness/prepare.py`：`auto rust src/main.at`（A2R 包车道，写 `harness/rust/src/`）→ `rustc --edition 2021 host/main.rs -o build/musk-next.exe` → `build/provenance.json` |
| 平台桥 | A2R 生成的 `a2x_runtime.rs` 承担 argv、环境、文件和控制台 I/O；手写 Rust 有 `host/main.rs`（把 Auto 入口的整数结果映射为进程退出码，trap 输出 `{"code":"trap","name":…}` 并退出 70）、`host/io_service.rs` 与 `host/session_service.rs`（宿主 I/O 与会话日志服务，见 [harness run loop](harness-run-loop.md) 与 [harness session store](harness-session-store.md)）。PLAN-111 起同一 `io_service.rs` 还在首个 APE 请求出现时拉起独立进程侧车 `musk-ape-tools` 并以 kill-on-close Job Object 回收（见 [harness ape tools](harness-ape-tools.md)） |
| 规则 | profile 方言、整条覆盖、依赖准入、激活顺序、资源计数全部在 Auto 源 |

`harness/rust/` 与 `harness/build/` 是再生产物，不入库。依赖只有 `rustc` 与
`auto`（`ace-candidate` 特性，由 `AUTO_ACE_RUST=ace` 选择、`proof.json` 证明
`engine=a2r`、`legacy_dispatches=0`），没有 Cargo 工作区或外部 crate。

## 命令

```
musk-next --help                                                        # 退出 0
musk-next --home <dir> --profile <name> [--overlay <file>] inspect-config
musk-next --home <dir> --profile <name> [--overlay <file>] start --once
musk-next --home <dir> --profile <name> [--overlay <file>]
          run [--json] [--max-steps <n>] [--session <id> [--new-session]] <prompt>
musk-next --home <dir> inspect <id>
musk-next --home <dir> list
```

`run`（PLAN-109）沿用本文的 profile 方言、准入和生命周期，在一个 turn 周围持有同一
生命周期；它的参数、事件、模型协议和失败终态见 [harness run loop](harness-run-loop.md)。
`run --session`、`inspect <id>` 与 `list`（PLAN-110）读写磁盘会话日志，契约见
[harness session store](harness-session-store.md)。

- 全局选项必须在子命令之前：子命令之后只接受 `--help`、`run`/`start` 的各自选项、
  `start` 的 `--once` 和 `inspect` 的位置参数（会话 id），其余一律 `bad_args`。
  `--profile` 只有 `run`、`inspect-config` 与 `start` 需要；`inspect`/`list` 只需
  `--home`。`--home` 缺省为 `%LOCALAPPDATA%/AutoMuskNext`（验收一律显式传入）。
  `start` 本阶段只支持 `--once`。
- 成功输出走 stdout：`inspect-config` 恰好一行有效配置 JSON，`start --once` 无输出，
  `inspect` 每行一个已提交事件，`list` 恰好一行 JSON 数组。
- 失败输出走 stderr：恰好一行诊断 JSON，含 `code`，按类附带 `id`、`field`、
  `missing` 或 `cycle`。退出码：0 成功；1 启动失败与存储/会话拒绝（`session_*`，
  见 session store 规范）；2 用法、文档或准入拒绝；3 fixture 资源计数未归零；70 Auto trap。
- 用法错误统一 `bad_args`（`field` 为出错的选项或 `command`）。具名 profile 文件
  不存在为 `profile_not_found`（`id` 为 profile 名），overlay 路径不存在为
  `overlay_not_found`。

## profile 文档

Atom 静态数据子集，发行内置、用户 profile 与 overlay 同一方言：

```
schema: "musk.profile/v1"
services: [
  { id: "B", provider: "test.service", requires: ["A"],
    settings: { label: "profile", token_env: "MUSK_FIXTURE_KEY", retries: 2, live: true } }
]
```

- 顶层只允许 `schema` 与 `services`，两者都必需；`schema` 必须等于
  `musk.profile/v1`，否则 `bad_schema`（`field=schema`）。
- 服务项只允许 `id`、`provider`、`requires`、`settings`；`id` 与 `provider` 必需。
  未知字段名或缺失必需字段为 `unknown_field`（`field` 为字段名）。
- `requires` 是字符串数组；`settings` 是标量对象，值可带引号或写成裸
  整数/`true`/`false`，输出按原拼写类型保留、键序保留。
- 支持 `//` 与 `#` 行注释、成员间可选逗号和尾逗号。
- 严格拒绝，均为 `bad_schema`：结构错误、未闭合字符串、字符串内的原始控制字符、
  双引号、反斜杠、`n`、`t`、`r` 之外的转义、同一对象内的重复键（含顶层重复）、
  带前导零或单独 `-0` 的数字记号（如 `007`）。裸记号只允许规范整数、
  `true`/`false` 或不含分隔符的词；其余词按字符串输出。

## 有效配置（SD-01）

层序固定：发行内置（`src/profile/builtin.at` 的 A→B→C 链）→
`<home>/profiles/<name>.at` → 显式 overlay。后层按 `id` **整条替换**前层条目，
不做字段合并；被替换条目保持原位置，新 id 追加在后。

- 重复 `id` 只在同一层内拒绝：`duplicate_id`，`id` 为重复的标识；跨层替换合法。
- `inspect-config` 输出 `{"schema":…,"services":[{"id","provider","requires",
  "settings","source"}…]}`，`source` ∈ `builtin`/`profile`/`overlay`。顺序是
  组合位置序（内置在前，后层新 id 追加），不是激活顺序。stdout 始终是恰好一行
  合法 JSON。相同输入逐字节相同。
- 脱敏：`*_env` 设置只输出引用名，从不解析进配置。这些环境变量的当前值按整值相等
  比对，出现在字符串类型的设置值或诊断 JSON 的 `id`/`field`/`missing`/`cycle` 中时替换为 `***`；
  仅包含该值的标识符不受影响，短秘密不会破坏输出。
- `inspect-config` 永不激活服务：不写事件日志，不取得实例资源。

## 准入与生命周期（SD-02）

准入在任何激活之前完成，失败即退出 2，事件日志不得出现任何记录：

| 诊断 | 条件 | 附带字段 |
|---|---|---|
| `bad_schema` | 方言/结构错误或 schema 值不符 | `field` |
| `unknown_field` | 未知字段或缺失必需字段 | `field` |
| `duplicate_id` | 同一层内重复 id | `id` |
| `missing_dependency` | `requires` 指向有效配置中不存在的 id | `id`（依赖方）、`missing` |
| `dependency_cycle` | 依赖图有环 | `cycle`（实际环成员，首尾相同） |

PLAN-108 唯一注册的提供者是 `test.service`；PLAN-109 起为 `run` 另注册
`session.memory`、`tools.probe`、`model.script`、`model.http`（见 [harness run loop](harness-run-loop.md)），
PLAN-111 起再注册 APE 工具的 `tools.ape`（见 [harness ape tools](harness-ape-tools.md)），
未注册的提供者准备失败。激活顺序是依赖序（同层按组合位置），与
`inspect-config` 的输出顺序不同。`start --once` 按准入给出的依赖序
逐个准备实例：

- 准备成功写 `start:<id>`；准备失败写 `fail:<id>`，随后已启动的实例按**逆序**
  写 `stop:<id>`，不写 `host.ready`，退出 1，stderr 为
  `{"code":"service_start_failed","id":…}`。
- 全部就绪写 `host.ready`，立即按逆序写 `stop:<id>`，最后写 `host.closed`，退出 0。
- 每个实例准备时取得一份资源并交给宿主，由对应的 `stop` 释放。失败的实例只回收
  自己尚未交出的那份。进程退出前核对资源计数，不为 0 时输出
  `fixture_resource_leak` 并退出 3——不依赖进程退出来兜底。
- 事件一行一条，追加到 `MUSK_FIXTURE_LOG`（未设置时不写）。`MUSK_FIXTURE_FAIL`
  是逗号分隔的 id 列表，令对应 fixture 的准备失败。
- 前台运行不派生子进程、不监听端口。`run` 另持有宿主 I/O 服务的工作线程，只发起
  loopback 的出站连接。

## 与旧版并存

`musk-next` 只读写 `--home` 之下的目录和显式给出的 overlay；不读取、不创建
`~/.config/autoos`（旧 Musk 的配置/会话根，`AUTOOS_HOME`/`MUSK_CONFIG_DIR` 可
改）、不占用 17201 等旧端口，也不依赖 Node、Auto 工具链或常驻 `aaid`。旧
`musk run/chat/serve` 入口与数据保持原样。
