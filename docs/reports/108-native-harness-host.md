# PLAN-108 交付报告 · 原生 Harness 启动、profile 与服务生命周期

> 2026-12-11。[Plan](../plans/archived/pre-dsh/108-native-harness-host.md) · [复审记录](../reviews/108-native-harness-host.md) ·
> 现行契约 [harness host](../specs/modules/harness-host.md) · [设计 014](../designs/014-native-harness.md) ·
> [路线 M1](../roadmaps/native-harness.md)

## 交付范围

- `harness/` 源包：`musk-next` 的 `--help`、`inspect-config`、`start --once`。profile 方言、整条覆盖、
  依赖准入、激活顺序和资源计数全部在 Auto 源（`src/main.at`、`src/profile/*`、`src/host/fixture.at`）；
  手写 Rust 只有 `host/main.rs`，把 Auto 入口的整数结果映射为进程退出码。
- 构建入口 `harness/prepare.py`：`auto rust src/main.at`（多模块 A2R 包车道，9 个模块）→ 校验
  `engine=a2r`、`legacy_dispatches=0` → `rustc --edition 2021` 冷链接 → 另建 42/44 双模块探针 →
  写 `build/provenance.json`（工具版本、Auto/源/生成物/二进制 sha256、命令、原始输出）。
- 验收套件 `tests/test_108_native_harness.py`：18 个用例，只消费 provenance 绑定的产物，缺失或
  陈旧即具名 preparation failure，用例内不生成、不编译。
- 规范增量 `docs/specs/modules/harness-host.md`（SD-01 有效配置与脱敏、SD-02 准入与生命周期），
  设计 014 §3 补充实际构建入口，路线 M1 状态行更新。

## 提交

| 提交 | 内容 |
|---|---|
| `a1e63a9` | 实现：源包、准备入口、验收套件、规范、设计说明 |
| `0a3a2ad` `db6621f` `f94f320` `4103b0a` | 独立复审第 1–4 轮（仅文档） |
| `2b24dff` | 修复轮 1：前导零整数、未知转义/控制字符/重复键拒绝，整值脱敏，选项顺序，旧根快照改元数据摘要 |
| `880ddf1` | 修复轮 2：重复键按对象独立作用域，裸 `-0`，规范对齐 |
| `60d1deb` | 修复轮 3：作用域退出裁剪键表，新增不同嵌套层级同名列的合法对照 |

依赖：Auto `auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`（sha256 `ce22a346…dcb37`，
`ace-candidate`）、`rustc 1.98.0`。未修改任何依赖仓。

## 验收对照

| AC | 结论 | 证据 |
|---|---|---|
| AC-01 源自 Auto 的独立原生产物，仓外可运行 | 达成 | A2R 证明 `engine=a2r, a2r_dispatches=1, legacy_dispatches=0`；42/44 探针产物哈希不同、输出分别为 `value:42`/`value:44`；可执行文件复制到仓外、`PATH` 仅系统目录时 `inspect-config` 正常；provenance 绑定全部来源与产物 |
| AC-02 profile 解析与诊断 | 达成 | 内置→profile→overlay 整条覆盖，`source` 归因；五类拒绝码均退出 2 并带 `id`/`field`/`missing`/`cycle`；重复 `inspect-config` 输出逐字节相同；秘密值不出现 |
| AC-03 启动失败与关闭的资源顺序 | 达成 | `start:A,start:B,start:C,host.ready,stop:C,stop:B,stop:A,host.closed` 退出 0；`start:A,fail:B,stop:A` 退出 1、stderr 单行 `{"code":"service_start_failed","id":"B"}`；无效图退出 2 且无事件；进程退出后无残留进程、无 TCP 套接字 |
| AC-04 新旧并存、无外部运行时、无监听 | 达成 | `~/.config/autoos` 前后快照一致（2091 个文件）；受限 `PATH` 下可运行；不派生子进程、不监听端口 |

## 本会话实际运行的测试

| 范围 | 结果 | 准备/构建 | 执行 |
|---|---|---|---|
| `python harness/prepare.py`（构建阶段，不计入用例） | 退出 0 | 42.6–90.6s（随机器负载） | — |
| `python tests/test_108_native_harness.py`，修复轮 1 提交，机器空闲 | 17/17 OK ×3 | 复用 | 1.158 / 1.218 / 1.151s，单例最大 0.41s |
| 同上，修复轮 2 提交，起始空闲 | 17/17 OK | 复用 | 约 2.1s，单例最大 0.759s |
| 同上，修复轮 3 提交，负载机器（work 侧开发运行） | 18/18 OK | 复用 | 1.826s |
| 同上，修复轮 3 提交，复审方权威运行（负载 4/12/11 个他人任务） | 18/18 OK ×3 | 复用 | 1.476 / 3.960 / 3.514s，单例最大 0.531s，重载峰值 1.123s |
| 判据灵敏度 | 通过 | — | 释放顺序突变为正序 → 套件退出 1；改动源文件或破坏可执行文件 → 18/18 具名 preparation failure；新增合法对照在修复前二进制上失败 |

新增用例 18 个，全部 ≤10s。保留的失败/慢跑记录：旧根快照用例在改为元数据摘要前，负载下分别
耗时 39.135s 与 21.482s（逐个打开并哈希 2091 个文件），超过门限，不计为通过证据。修复轮 3
提交 work 侧未取得空闲机器取证（等待 30 分钟后放弃），空闲/负载计时以复审方第 4 轮为准。

## 复审过程

独立复审上下文共 4 轮：第 1–3 轮 `needs_fix`，第 4 轮 `pass`。修复轮共用满 3 轮上限。

- 第 1 轮：前导零裸整数导致 stdout 非合法 JSON（S2），以及规范表述、stderr 未脱敏、方言过宽、
  短秘密破坏标识符等精度项。
- 第 2 轮：修复轮 1 引入——嵌套对象解析时清空外层键表，被嵌套对象隔开的重复键漏拒。
- 第 3 轮：修复轮 2 引入——作用域退出不裁剪键表，不同嵌套层级的同名列被误拒。连续两次失败后
  在 Plan §9 记录诊断：判据只有“应拒”反例，缺少“不同层级同名列必须接受”的合法对照。
- 第 4 轮：双向对照（合法 10 例、拒绝 9 例）同时成立，无新发现。

## 剩余限制

- Auto trap → 退出 70 的路径只做了静态核对，没有运行时触发用例。
- 旧根快照是元数据摘要（路径、大小、修改时间），对保持大小与修改时间的改写不敏感。
- `rustc` 链接产物不可逐字节复现；生成的 Rust 源一致，provenance 按次绑定产物身份。
- 发行内置 profile 本阶段就是 A→B→C 的 fixture 链，唯一注册的提供者是 `test.service`；真实模型、
  会话与 APE 工具由 PLAN-109…111 交付。
- `--home` 缺省根 `%LOCALAPPDATA%/AutoMuskNext` 已实现，验收一律传显式目录。

## 清理

合回后移除 worktree `D:/autostack/.wt/musk-108/auto-musk` 与分支 `plan-108-dev`，删除暂存区
`D:/autostack/plan-artifacts/plan-108/`（探针、证据、冒烟目录）。构建中间物 `harness/rust/`、
`harness/build/` 不入库，随准备入口再生。无未解决问题持有。
