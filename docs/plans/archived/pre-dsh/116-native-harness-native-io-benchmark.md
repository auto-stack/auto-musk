---
plan_id: PLAN-116
status: archived
completion_kind: cancelled
feature_name: 原生宿主 I/O 优化与 DSH 同负载基准
author: [Codex]
created_at: 2026-12-13
updated_at: 2026-12-13
plan_revision: 1
current_step: 0
total_steps: 7
supersedes_spec_components:
  - docs/specs/modules/harness-host.md
  - docs/specs/modules/harness-run-loop.md
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-116 · 原生宿主 I/O 优化与 DSH 同负载基准

> **已取消 · 2026-12-13**　原型路线终止，未进入实施。下文是撤销前的草案，仅供追溯。新路线见[源码移植路线](../../../roadmaps/native-harness.md)。

## 0. 变更摘要

M2-A，前置 PLAN-115。降低原生宿主与 Auto 间的 I/O 开销，给出同一台 Windows 机器上优化前后和 DSH RC.5 的可复跑数据，完成 M2-A 联验。

## 1. 目标

- 三端同输入采样有效且可独立重算（AC-01）。
- 接缝有实测改进，资源范围完整（AC-02）。
- 语义及恢复无退化，M2-A 联验通过（AC-03）。

## 2. 架构方案

固定工作负载 → 三个已验身份的 CLI → 同一模型夹具 → 语义校验 → 交替采样与进程树统计 → 原始样本与差异报告。相对路径以仓库根为准，Auto 模块简写相对 `harness/src/`。

## 3. 技术栈

Windows x64，Auto → Rust 原生构建，Python 进程级验收。使用 Windows 进程树计数器及隔离的 DSH Node 环境。

## 4. 需求分析与背景调查

[设计 014 §2–6.1](../../../designs/014-native-harness.md) · [M2-A 路线](../../../roadmaps/native-harness.md#m2) · [host](../../../specs/modules/harness-host.md) · [run-loop](../../../specs/modules/harness-run-loop.md)

调研基线为 auto-musk `52a442d`。harness/src/host/bridge.at 的 http_open、http_poll 和 harness/host/io_service.rs 的 serve_stream、watcher_loop 通过文件交换字节。session/disk.at 逐次同步，APE 按需启动。tests/measure_111_closure.py 的 build_fixture、measure 测 150 轮无工具历史，约 14 MB 的旧结果不含侧车。

用户已确认按源码对照制定第二批计划。本文为 r1 草案，§5 的新增参数与阈值为拟定方案。实施范围限 auto-musk 的独立 harness、测试及相关规范。外部仓库作只读依赖，旧版发布切换归 M4。进入 work 前核对 PLAN-115 的落地哈希和 §5 依赖；本批此前计划的新增接口均为预期形态。

### DSH 源码映射与行为兼容矩阵

固定 `dsh-v0.2.2-rc.5`（`9c2670d3`）。下表是目标与差异决策，实测结论填入 §9。

| DSH 路径与符号 | Musk 落点 | 目标 | 取舍 |
|---|---|---|---|
| `benchmarks/agent-continuation/workload.ts` · `syntheticHistory / response` | tests/measure_116_comparison.py（新增） | 自主替代 | 两端通过各自正式 API 造同一语义历史，避免比较不同磁盘格式 |
| `packages/bundle/headless/src/index.ts` · `apply` | harness/src/main.at · main 与 host/bridge.at | 部分复刻 | 对照 headless 续跑和首个可见输出，暂缓桌面成本 |

## 5. 详细设计

1. 从 115 落地主线冻结 A，优化版 B，RC.5 headless C。分别记录 commit、构建命令和模式、依赖锁、可执行与侧车 SHA-256、Node/Auto/Rust 版本、CPU/内存/电源与缓存条件。C 需实际运行 DSH 的 headless 入口，禁止用其仓库内预录数字。

2. 固定三组：空历史一次输入返回 OK；相同 prompt、一个相同 schema 纯工具、真实执行一次、两次请求；150 轮已结算同文历史后新进程再问一次。使用同一本机响应器与固定分片、正文、工具结果、无额外注入延迟，核对可见工具数和历史摘要。区分产品强制前缀，无法对齐者列不可比并修正夹具。

3. 冻结测量窗口后先测 A。统计文件读写次数与字节、轮询唤醒、同步次数。优先试公开 Auto 直接绑定；若不通，优化分片批传或通知等待。选一条实测热点落地，用冻结产物 A 做前后对照。禁止合并跨提交的持久化屏障或通过延迟首片换取吞吐。

4. 每组预热一次，正式采用 ABC、BCA、CAB 轮换，另加 ABC、CBA 两轮，共每端 5 个新进程热缓存样本。空闲时串行运行，记录从创建到首个可见正文、退出、历史恢复首个可比请求的耗时，树内同步采样工作集总和的峰值、CPU、安装独占/共享依赖和日志字节。包含启动器、Node 与 APE 后代，独立模型服务器排除。列原值、采样周期、中位数与范围。

5. 同一负载下 B 的目标接缝操作数或传输字节中位数须低于 A，且目标时延中位数改善，其他时延或工作集恶化超过 10% 时第二轮复验并解释或回退重做。10% 是调查触发值。保留可重算样本到交付报告，M3 再做多平台、Pi 和发布阈值判定。

6. RC 的 package.json 声明 Node >=24.9.0 和 pnpm@11.28.5。隔离副本中用 pnpm run dsh --help 核对 CLI 参数并记录实际 profile 启动方式。先跑同载荷的正确性对照。比较产品启动时采用预构建发行入口，源码启动器成本另列，禁止把 pnpm 构建时间并入 RC 数据。

### 规范增量

- SD-01 `docs/specs/modules/harness-host.md`，增加接缝选择、产物身份及生命周期约束（AC-01、AC-02）。
- SD-02 `docs/specs/modules/harness-run-loop.md`，更新 HTTP 传输与取消边界，保持事件语义（AC-02、AC-03）。

合入时在设计 014 §6.1 回填实际选择和保留差异，在路线 M2-A 回标本行及报告链接。

## 6. 测试设计

以下用例均待执行。T-02 新增 `tests/test_116_native_io_benchmark.py`，按 V 编号提供可独立运行的测试。使用隔离 home、工作区与运行目录，捕获真实进程退出、请求、事件及磁盘结果。实施完成后在 worktree 根目录执行以下命令。

```powershell
python harness/prepare.py
python tests/test_116_native_io_benchmark.py
```

核对 `harness/build/provenance.json` 与本次 `harness/build/musk-next.exe` 的哈希。回归逐个执行 `python <文件>`，范围为 `tests/test_108_native_harness.py`、`tests/test_109_agent_loop.py`、`tests/test_110_session_store.py`、`tests/test_111_ape_tools.py`、`tests/test_112_service_registry.py`、`tests/test_113_model_providers.py`、`tests/test_114_tool_registry.py`、`tests/test_115_agent_scheduling.py`。

计时命令（T-04 新增）依次用 `python tests/measure_116_comparison.py --selfcheck`、`python tests/measure_116_comparison.py --run <配置.json>`、`python tests/measure_116_comparison.py --verify <样本.json>` 自检、写样本和重算。配置包含 A/B/C 的 argv、cwd、哈希、工作负载版本和输出目录。

- V-01 新建 tests/measure_116_comparison.py。--selfcheck 用坏 SHA、缺子进程、时钟倒序、错误结果和缺样本验证统计拒绝。--run 从配置中绑定 A/B/C 绝对路径与哈希，--verify 独立重算样本。共 45 条有效记录。
- V-02 相同碎片和延迟的流、取消、侧车崩溃、日志同步失败和 110 三个强杀停点分别跑 A/B，逐项比较 stdout 语义、请求、外部计数与退出码。记录目标热点下降的原始计数。
- V-03 用真实子进程分配已知工作集并停留多个采样周期，确认总量随之上升，退出后回落。无工具时没有 APE 进程，有工具时必须观察到 APE。缺组、超时或孤儿进程判失败。
- V-04 M2-A 联验独立于计时。B 的直连 TLS 和真实 aaid 接本地模型，各跑 503 后重试、两种真实贡献、跨进程续跑，核对无重复执行和历史投影。

**V-05 双端对照。** A、B、C 三端均须提交三组结果。额外的 DSH 原生基准可用 pnpm run build:bench 构建，仅用于定位差异。 用 `git -C D:/github/deepseek-harness show 9c2670d3:benchmarks/agent-continuation/workload.ts` 核对入口。基于固定提交的隔离副本运行，记录实际命令、版本、输入、原始输出摘要和归一化差异。按设计 §6.1 比较，禁止以当前 alpha 检出代替 RC。三组实跑为必验项。

## 7. 验收标准

- AC-01 三端同输入采样有效且可独立重算（V-01、V-03）。
- AC-02 接缝有实测改进，资源范围完整（V-02、V-03）。
- AC-03 语义及恢复无退化，M2-A 联验通过（V-02、V-04）。
- AC-04 复审独立核对 V-05 与全部差异，逐项标记已验证、未测或暂缓。合入负责人核验落地代码、规范增量、回归结果及报告。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-116/auto-musk`，分支 `plan-116-dev`。按 T 编号登记同名任务。定型由核心负责人完成，Flash 指 DeepSeek Flash，可按已冻结输入独立派工。

- [ ] T-01 派工=核心负责人先定型，前置 PLAN-115。锁定 A/C 与三组输入、统计窗口及采样程序，先拿到两端正确请求，再用实际工具链跑直接绑定小探针；把样例、命令和决策写入 §9（owner_stage: work，AC-01–04）。
- [ ] T-02 派工=Flash，前置 T-01。在 `tests/test_116_native_io_benchmark.py` 编写 V-01–04 的输入与断言，收集 V-05 对照输入并记录两端启动参数。先用错误输入验证断言能捕获错误，并记录当前实现缺失的行为（owner_stage: work，AC-01–04）。
- [ ] T-03 派工=核心负责人，前置 T-01、T-02。在 harness/src/host/bridge.at 和 harness/host/io_service.rs 实现一条热点优化，保留计数与可复查的 A/B（owner_stage: work，V-01、02，AC-01、02）。
- [ ] T-04 派工=核心负责人，前置 T-03。完善 tests/measure_116_comparison.py 的进程树、样本验证与报告，执行完整轮换和 M2-A 联验（owner_stage: work，V-01–04，AC-01–03）。
- [ ] T-05 派工=Flash 整理并执行，核心负责人核签，前置 T-04。完成 §5 规范增量、§6 回归与 V-05，记录产物哈希、实测及偏差（owner_stage: work，AC-01–04）。
- [ ] T-06 派工=独立复审，前置 T-05。绑定提交与当前修订，独立复验 V-01–05，独立运行三端同输入对照，复算中位数，用长驻子进程排除漏计；核对原始响应和日志同步，出具正式结论（owner_stage: review，AC-01–04）。
- [ ] T-07 派工=合入负责人，前置 T-06 通过。按 AGENTS.md 在 rebase 前后运行 wt-guard，快进合入并核对落地树；复验受影响用例，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，原 r1 草案依用户决定撤销。实施、复审与合入均未发生，后续无任务。

## 10. 待澄清事项

T-01 由性能负责人给出隔离的 DSH 构建与启动实录、最小 profile 和目标热点。若无法获得匹配的真实工具或完整进程树，保持比较待验，禁止推断性能领先。
