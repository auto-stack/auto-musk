---
plan_id: PLAN-112
status: archived
completion_kind: cancelled
feature_name: 服务注册与 Profile 组装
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

# PLAN-112 · 服务注册与 Profile 组装

> **已取消 · 2026-12-13**　原型路线终止，未进入实施。下文是撤销前的草案，仅供追溯。新路线见[源码移植路线](../../../roadmaps/native-harness.md)。

## 0. 变更摘要

M2-A，前置 M1。让新增模型或工具实现只需提供实现和注册项。用同一份解析结果驱动启动、实际运行与退出，保留 M1 profile 和失败语义。

## 1. 目标

- 第三个提供者可通过注册接入，覆盖结果真正参与运行（AC-01）。
- 依赖环、版本不符与启动失败均按约定拒绝，实例全部释放（AC-02）。
- M1 诊断与旧模型、APE 调用可复验（AC-03）。

## 2. 架构方案

内置层 → 具名层 → overlay → 依赖图 → 版本化服务描述 → 有序实例 → run_once → 逆序回收。相对路径以仓库根为准，Auto 模块简写相对 `harness/src/`。

## 3. 技术栈

Windows x64，Auto → Rust 原生构建，Python 进程级验收。使用现有 Atom 方言与静态注册。

## 4. 需求分析与背景调查

[设计 014 §2–6.1](../../../designs/014-native-harness.md) · [M2-A 路线](../../../roadmaps/native-harness.md#m2) · [host](../../../specs/modules/harness-host.md) · [run-loop](../../../specs/modules/harness-run-loop.md)

调研基线为 auto-musk `52a442d`。harness/src/profile/effective.at 的 compose 与 validate.at 的 validate 已实现覆盖和拓扑检查。host/fixture.at 的 known_provider 是六个名称的白名单，host/run.at 的 find_by_providers、count_provider 又枚举一次。新增模型会同时改动两处。tests/test_108_native_harness.py 已限定日志与诊断。

用户已确认按源码对照制定第二批计划。本文为 r1 草案，§5 的新增参数与阈值为拟定方案。实施范围限 auto-musk 的独立 harness、测试及相关规范。外部仓库作只读依赖，旧版发布切换归 M4。M1 的前置证据见 [111 交付报告](../../../reports/111-native-harness-ape-tools.md#实测)。

### DSH 源码映射与行为兼容矩阵

固定 `dsh-v0.2.2-rc.5`（`9c2670d3`）。下表是目标与差异决策，实测结论填入 §9。

| DSH 路径与符号 | Musk 落点 | 目标 | 取舍 |
|---|---|---|---|
| `packages/boot/app-boot/src/profile.ts` · `loadProfile / composeEntries` | profile/effective.at · compose | 部分复刻 | 保留层序和稳定 id。Atom 按条替换，省去 npm 解析 |
| `apps/cli/src/profile-boot.ts` · `runProfile` | host/registry.at（新增）与 host/fixture.at · start_all / stop_all | 自主替代 | 静态工厂表和实例所有权取代运行时模块加载 |

## 5. 详细设计

1. 在 harness/src/host/registry.at 定义描述项（provider、角色、接口版本、准备与释放入口）和运行绑定（服务 id、描述项索引、设置、依赖索引）。Auto 若无函数指针，用带标签的静态分派及唯一工厂表。重名注册在构表时拒绝，不能依赖表项顺序。

2. 保持 musk.profile/v1 的标量 settings。可选 settings.api_version 缺省为角色 v1；显式不支持的版本报 service_version_mismatch（退出 2，指出 id）。同层重复、缺依赖、环仍在激活前拒绝。未知 provider 维持 M1 准备失败及回滚。inspect-config 只组合和脱敏。

3. start --once 可只含 test.service。run 要求 model 与 session 各一，工具按逻辑名唯一。112 先保留单个 probe，114 扩为多名。将实际请求所用的 Provider 从就绪实例取出，禁止 run_once 再扫描 provider 名。每次运行独占实例，准备中失败先释放自身，再逆序关闭成功项。

4. 在 `H/profiles/dev.at` 的 `services` 数组放入 `{id:"m",provider:"model.script",settings:{script_dir:"F"}}` 与 `{id:"s",provider:"session.memory"}`。在 `swap.at` 的同名数组只放 `{id:"m",provider:"model.http",settings:{url:"http://127.0.0.1:18080/v1/chat/completions"}}`。两层均声明 `schema:"musk.profile/v1"`，端口以测试服务实际绑定值为准。用本机端口收到的请求证明替换生效。测试扩展通过测试构建注册第三个模型实现，发布表不含该测试项。

5. 组合样例用 `inspect-config` 核验来源，再运行 `musk-next --home H --profile dev --overlay swap.at run --json 你好`。预期模型端仅 HTTP 收到一条用户输入，配置诊断不能带出 *_env 所指的值。

### 规范增量

- SD-01 `docs/specs/modules/harness-host.md`，固定白名单改为版本化注册和实例回收（AC-01、AC-02）。
- SD-02 `docs/specs/modules/harness-run-loop.md`，按 provider 名扫描改为按角色取绑定，维持旧诊断（AC-01、AC-03）。

合入时在设计 014 §6.1 回填实际选择和保留差异，在路线 M2-A 回标本行及报告链接。

## 6. 测试设计

以下用例均待执行。T-02 新增 `tests/test_112_service_registry.py`，按 V 编号提供可独立运行的测试。使用隔离 home、工作区与运行目录，捕获真实进程退出、请求、事件及磁盘结果。实施完成后在 worktree 根目录执行以下命令。

```powershell
python harness/prepare.py
python tests/test_112_service_registry.py
```

核对 `harness/build/provenance.json` 与本次 `harness/build/musk-next.exe` 的哈希。回归逐个执行 `python <文件>`，范围为 `tests/test_108_native_harness.py`、`tests/test_109_agent_loop.py`、`tests/test_110_session_store.py`、`tests/test_111_ape_tools.py`。

- V-01 用内置 A/B/C 加上述覆盖，inspect-config 连跑两次逐字相等，m 只有 url、来源 overlay，无激活。run 使用本地 SSE，脚本目录故意缺失仍能完成。
- V-02 依次喂入重复、缺依赖、A↔B、版本 99。退出 2，断言 duplicate_id、missing_dependency、dependency_cycle、service_version_mismatch，资源和请求数均零。
- V-03 MUSK_FIXTURE_FAIL=B 时退出 1，日志恰 start:A、fail:B、stop:A。成功时 A B C 启动，ready，C B A 释放，closed。再测未知 provider、第二模型和缺会话，沿用旧码，失败不发请求。
- V-04 只在测试表登记第三个模型并用所发请求中的唯一标记验证实际分派。去掉注册项同例必须失败。重复注册不得覆盖。连续两次运行无残余句柄，111 的 A/B 替换仍通过。

**V-05 双端对照。** 两端组合 base、用户层及命令层，替换同一 id 并追加新 id。比较生效者和顺序，独立记录字段合并差异。 用 `git -C D:/github/deepseek-harness show 9c2670d3:packages/boot/app-boot/src/profile.ts` 核对入口。基于固定提交的隔离副本运行，记录实际命令、版本、输入、原始输出摘要和归一化差异。按设计 §6.1 比较，禁止以当前 alpha 检出代替 RC。上游无法执行时记录阻塞和替代验证，只对实跑行为给出兼容结论。

## 7. 验收标准

- AC-01 第三个提供者可通过注册接入，覆盖结果真正参与运行（V-01、V-04）。
- AC-02 依赖环、版本不符与启动失败均按约定拒绝，实例全部释放（V-02、V-03）。
- AC-03 M1 诊断与旧模型、APE 调用可复验（V-03、V-04）。
- AC-04 复审独立核对 V-05 与全部差异，逐项标记已验证、未测或暂缓。合入负责人核验落地代码、规范增量、回归结果及报告。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-112/auto-musk`，分支 `plan-112-dev`。按 T 编号登记同名任务。定型由核心负责人完成，Flash 指 DeepSeek Flash，可按已冻结输入独立派工。

- [ ] T-01 派工=核心负责人先定型，前置 M1。用正式 A2R 入口编译两种工厂和逆序释放探针，冻结描述项、api_version 与错误优先级；把样例、命令和决策写入 §9（owner_stage: work，AC-01–04）。
- [ ] T-02 派工=Flash，前置 T-01。在 `tests/test_112_service_registry.py` 编写 V-01–04 的输入与断言，收集 V-05 对照输入并记录两端启动参数。先用错误输入验证断言能捕获错误，并记录当前实现缺失的行为（owner_stage: work，AC-01–04）。
- [ ] T-03 派工=定型后 Flash 按样例实施，核心负责人检查接口，前置 T-01、T-02。新增 host/registry.at，接入 profile/validate.at 和 host/fixture.at，完成注册、准入与失败回收（owner_stage: work，V-01、02，AC-01、02）。
- [ ] T-04 派工=核心负责人，前置 T-03。改 host/run.at 的 run_once，接真实模型和会话实例，删除重复名表，用第三个模型证明扩展（owner_stage: work，V-01–04，AC-01–03）。
- [ ] T-05 派工=Flash 整理并执行，核心负责人核签，前置 T-04。完成 §5 规范增量、§6 回归与 V-05，记录产物哈希、实测及偏差（owner_stage: work，AC-01–04）。
- [ ] T-06 派工=独立复审，前置 T-05。绑定提交与当前修订，独立复验 V-01–05，交换两个注册项次序，注入中途准备失败，再用 HTTP 捕获排除只换配置未换消费者，出具正式结论（owner_stage: review，AC-01–04）。
- [ ] T-07 派工=合入负责人，前置 T-06 通过。按 AGENTS.md 在 rebase 前后运行 wt-guard，快进合入并核对落地树；复验受影响用例，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，原 r1 草案依用户决定撤销。实施、复审与合入均未发生，后续无任务。

## 10. 待澄清事项

T-01 由宿主负责人验证静态标签分派能跨 Auto 模块传递。若两种工厂都无法经现行构建调用，提交最小源、生成物与编译诊断，暂停 T-03。
