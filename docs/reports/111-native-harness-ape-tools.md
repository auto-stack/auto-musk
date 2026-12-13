# PLAN-111 交付报告 · APE 工具与首个原生闭环

> 2026-12-12。[Plan](../plans/archived/pre-dsh/111-native-harness-ape-tools.md) · [复审记录](../reviews/111-native-harness-ape-tools.md) ·
> 现行契约 [harness APE tools](../specs/modules/harness-ape-tools.md) · [harness run loop](../specs/modules/harness-run-loop.md) ·
> [harness session store](../specs/modules/harness-session-store.md) · [设计 014](../designs/014-native-harness.md) ·
> [路线 M1](../roadmaps/native-harness.md)

## 交付范围

- **公开路径探针** `harness/probes/ape-public/`：只依赖 auto-lang 的公开 API，依次验证真实生成、新点准入、
  安装/取回、真实执行四个阶段，外加已支持的 `tool.command/v1` 对照。它先以具名阻塞 `ape_public_path_blocked`
  留下上游缺口，上游放行后四阶段全部通过（退出 0）。日常套件在上游已放行却退回阻塞分支时失败。
- **上游依赖**：auto-lang PLAN-1333 新增扩展点 `harness.tool/v1`（常量、声明白名单、候选准入、再导出），已在
  auto-lang master 交付（代码 `b5b5ae729d`）。本计划消费的版本是 `dd91f308`。
- **APE 旁路进程** `harness/ape-host/`：安装、授权、撤销、按点与选择键取回步快照、分派准入时重读权限与
  活动代次、经公开的有界路径执行已安装的字节。harness 二进制不用 Cargo，链接不了 auto-ape 的 crate，所以
  APE 侧是这个并排进程，经运行目录里的请求/应答文件与宿主通信。准备阶段离线构建它并把摘要和上游提交写进
  provenance。
- **profile 选择**：服务 `tools.ape` 显式绑定唯一的 `(package_id, contribution_id, selector)`，另有可选的包文件、
  版本钉和必填的签名策略。即使 APE 把新装的包标成已授权，没有显式绑定也不公布工具。同名多提供方是配置
  拒绝 `tool_provider_conflict`（退出 2）。
- **结算**：与 109、110 同一条链。未授权、被撤、代次变更、预算耗尽、参数或结果不合约、载荷不是
  `str -> str`，各自以明确的代码作为该调用唯一的结果结算；不向模型提交部分结果。参数与结果各限 64 KiB。
- **验收套件** `tests/test_111_ape_tools.py`（16 个用例）与单独的测量入口 `tests/measure_111_closure.py`。
- **规范** `docs/specs/modules/harness-ape-tools.md`（SD-01、SD-02），交叉引用，设计 014 §5 的接缝说明，路线 M1 行。

## 提交

| 提交 | 内容 |
|---|---|
| `788bce6` 之前及 `1607cb9`、`2cb70a4` | T-01 探针、日常套件、阶段复审（阻塞分支） |
| `76cd927`、`c9f2726` | 探针安装代次期望的修正与增量复审 |
| `08fbe45` | 探针套件在上游已放行时要求通过分支 |
| `1dcba43` `1cc5230` | 旁路进程、运行目录接缝、准备步骤、profile 服务、Auto 侧接线、第二个停点、随宿主退出的 Job Object |
| `1e773c9` | 验收套件与测量入口 |
| `accd550` | 规范与交叉引用 |
| `9297823` | 终审（仅文档） |

依赖：Auto `auto 0.1.0+plan-890-verified-r7-t19-176-g5ad481d-dirty`、rustc/cargo 1.98.0、auto-lang `dd91f308`。
本计划自身的改动只在 auto-musk；上游改动由 auto-lang PLAN-1333 单独交付。

## 验收对照

| AC | 结论 | 证据 |
|---|---|---|
| AC-01 新点公开执行路径已签收，两个真实 ABC 包执行出不同结果 | 达成 | 探针四阶段 `pass`；`test_v01_switch_providers…`：只改 profile 里的绑定，公布的 schema 相同，第二次模型请求带 `{"text":"M1-A"}` 或 `{"text":"M1-B"}`，执行数各 1 |
| AC-02 安装、参数、执行阶段的拒绝可分辨，权限与版本约束实际分派 | 达成 | `test_v02_*`：版本钉 `tool_version_mismatch`、错宿主 `ape_incompatible`、坏包 `ape_integrity`、未授权 `tool_not_authorized`、重名 `tool_provider_conflict`、坏参数 `bad_tool_args`；握手后撤销 `tool_revoked`、取消退出 130，每一步执行数都是 0 |
| AC-03 受控超限、取消与重启产生确定结算 | 达成 | `test_v03_*`：燃料耗尽、结果超限或不合约都作为唯一结果结算，模型历史里没有部分结果；快照与分派之间代次变化被挡；`test_v04_kill_after_commit…`：已提交未落结果为 `tool_outcome_unknown`，外部计数不变，不重跑 |
| AC-04 M1 闭环与初始资源测试可重放 | 达成 | `test_v04_next_process_resumes…`：新进程续跑，已结算的工具不再执行；测量入口的五个样本见下 |

独立终审另做 12 组、54 项自设反例，全部符合契约；8 处计划外落点全部裁定为可接受的本地落点。

## 实测

落地树上（`harness/` 与 `tests/` 同通过复审的提交逐字节相同；机器有负载）：

| 范围 | 结果 | 执行 |
|---|---|---|
| `python tests/test_111_ape_tools.py` | 16/16 OK | 14.6 s |
| `python tests/test_111_ape_public.py` | 3/3 OK | 2.7 s |
| `python tests/test_110_session_store.py` | 14/14 OK | 6.7 s |
| `python tests/test_109_agent_loop.py` | 21/21 OK | 16.9 s |
| `python tests/test_108_native_harness.py` | 18/18 OK | 1.6 s |

复审在空窗下连跑 3 轮 `test_111_ape_tools`，最慢用例 1.194 s。准备阶段（含旁路进程的离线构建）42–115 s，不计入用例。

## M1 闭环测量（V-05）

夹具是准备阶段生成并校验的日志：150 个已结算的无工具轮次、1050 条历史事件、163 917 字节。每次用新进程和
新运行目录，从同一 home 与会话 `m1` 续跑并结算一个轮次。下表是终审在空窗下自己跑的一轮，以及 work 阶段的
两轮；原始样本在交付时折叠进本报告，暂存区随后删除。

| 轮次 | 首个事件 | 整轮 | 进程树峰值工作集 | `inspect` 恢复 |
|---|---|---|---|---|
| 终审（空窗） | 0.81–1.30 s | 5.5–11.1 s | 约 14 MB | 0.698 s / 1085 条 |
| work（负载下） | 1.30–1.57 s | 7.6–14.2 s | 13.8–14.4 MB | 1.133 s |
| work（较空） | 0.90–1.29 s | 6.6–9.8 s | 13.9–14.3 MB | 0.767 s |

产物与依赖：`musk-next.exe` 2 068 992 字节，不链接任何 crate；旁路进程 37 816 320 字节，这个工作负载的 profile
里没有 `tools.ape` 服务，所以它不启动；日志从 163 917 字节增长到 238 322 字节。缓存条件是热缓存（Windows
没有可用的丢缓存接口）。整轮耗时对机器负载敏感，峰值工作集稳定。

可比对照：DSH rc.5 的 agent 续跑记录是另一种工作负载，没有重测；Pi 没有可复用的基准。缺失项在测量入口的
输出里列明。产品性能对照由 M3 收口。

## 计划外落点

均已写进规范，并由终审裁定。

- 预算耗尽没有用会循环的受控插件，因为上游的文本入口只接受单返回体的源；改在真实准入的字节上用宿主一侧的
  燃料覆盖观察。
- 重复的 call ID 会再执行一次（不做结果缓存）。
- 签名策略只准入 `none`：上游的 `sideload` 不校验签名，完整性靠包的摘要链与 ABC 的所有者校验。
- 版本钉是唯一可观察的错版拒绝，版本不符的包在上游照样能打包和安装。
- 错误码分两类：`ape_*` 是安装与基础设施错误，终止 turn；`tool_*` 作为该调用的结果结算，turn 继续。

## 已知限制

- 快照之后篡改已安装的字节，分派以 `ape_integrity` 结算，而规范的分派准入表写的是 `tool_generation_changed`；
  行为安全（执行数 0），表的措辞待补一条。
- `install` 遇到已存在的同一包 ID 时不比对磁盘上的包文件与已安装字节。
- `bad_tool_config`（退出 2）没有入库的用例。
- 旁路进程按路径绑定 auto-lang 主检出；换机器布局或新检出时会具名失败，需要改路径依赖。
- 控制台控制信号入口仍只做了代码走查（109 遗留）；没有真实供应商模型与 TLS（M2）；没有 Linux 分支。
