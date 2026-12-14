---
plan_id: PLAN-017
status: archived
feature_name: 包导出、活根所有权与长进程验收
author: [Codex]
created_at: 2026-12-14
updated_at: 2026-12-14
plan_revision: 2
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-017 · 包导出、活根所有权与长进程验收

## 0. 变更摘要

R2-A 补差，前置为 PLAN-016 已复审并落地。让消费者证明包导出和长进程资源行为。明确谁持有根、何时释放，以及回收后哪些对象仍可观察。

## 1. 目标

- 包入口的值和类型对应有实际消费证据。
- 所有长期根在跨轮和复用后保持身份。
- 工作集与回收负控完整，R2-A 补差复验完成。

## 2. 架构方案

vendor/cosmokit/src/index.at、misc.at 和 vendor/cosmokit/tests/index.spec.at。保留既有对外调用入口。先复现原偏差，再检查修复与故意退化的行为。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/index.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/cosmokit/src/index.ts`，blob `b6b7144168ae62cf1242fe051baa4ba35babcaa7`。
- 010 只由测试调用 js_heap_collect。index.spec.at 的正对照只携带 r0，最后又传回原 roots；检查 retained_ok 在正对照前。TS 探针给 flat_live、slots_reused 填常量。已有回执记录槽位，缺少工作集。010 复审 F-1 标出 Promisify 等缺项。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. 从 RC 的运行时枚举和 TS 类型导出表生成预期。Auto 端用独立消费工程真实导入并调用映射后的 40 个运行时入口，另编译类型正反样本。核对 Promisify、MaybeArray、Get、Extract 等实际名称和约束。列出仅 Auto 使用的辅助项。手写同名列表不能作为绑定证据。

2. 定义根所有者、进入与离开时机，覆盖订阅者、闭包捕获、访问器、原型、视图、快照和跨消费者共享。接入正常调用链的生命周期，回收仅发生在可枚举所有活根的安全点。验证漏根、槽位复用及陈旧句柄，禁止把旧引用解释为新对象。

3. 把内存计量与双方可比的结果分开。保留实际 TS 行为与 Auto 自身的 heap_metrics，外部采样 Windows 工作集和专用字节。每轮记录 alloc/reclaim/live/free/slots，使用同一时间点核算，强引用清除后重新采样。

### 文件与接口

复用原编号 010 对应的 `upstream/maps/vendor/cosmokit/src/`、`tools/dsh/probes/` 与 `vendor/cosmokit/tests/`；修改原验证条目并记录补差计划号。复用现有锁和产品入口。新增 `tests/test_dsh_017_package_lifetime.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：把本轮识别的“实测 40 个绑定、类型导出与真实回收”从待补证据更新为实测范围，保留原交付记录（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_017_package_lifetime.py
```

- V-01 实编独立消费者，分别删除别名、类型重导出和错绑来源模块，验证失败。列出 40 个对应项，检查跨入口状态共享。至少一次在原仓包布局构建，不能只在摊平后的测试包通过。
- V-02 三个长期根全程存活，3×1000 瞬态图后逐轮复查内容与身份。正对照额外保留 3×100 个图，再清除这些额外根，复查全部原根并验证 live 恢复基线，alloc−reclaim=live。
- V-03 模拟消费者关闭、回收、同槽重用，旧句柄不可读到新对象。验证原型、访问器、数组、视图、快照和捕获单元的可达性。施加漏根和禁回收变体，分别应检测到身份错误和持续增长。
- V-04 记录预热、每轮、正对照、释放后的工作集和专用字节。用稳定活跃集验证长进程，计量缺失判待验。重放复核报告第 2 节七个反例，逐项附修复前的首差异和修复后的双端原值。运行 001～010 全量并重算 17 项原测的已验与未验归属。

- V-05 回归 001～010。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。另运行 `python -B -m unittest discover -s tests -p "test_dsh_*.py"`。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 包入口的值和类型对应有实际消费证据（V-01）。
- AC-02 所有长期根在跨轮和复用后保持身份（V-02、V-03）。
- AC-03 工作集与回收负控完整，R2-A 补差复验完成（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-017/auto-musk`，分支 `plan-017-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 PLAN-016 已复审并落地。核准根协议、真实消费入口、可达边、工作集采样时点与稳定条件。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，整理类型导出清单、长进程控制组和分阶段采样，建立消费方类型检查，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。接入实际根持有与退出机制，修复正对照、失效句柄和消费者检查，更新 index.toml 依赖说明。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，按 T-03 冻结的类型清单补显式 re-export，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。以两个独立消费者交错释放和重用槽位，核对未调用测试专用回收函数也能完成正常生命周期。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-017 r1，outcome: pass，next: 确认 016 落地后进入 work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-14，stage: work (T-01)：核准包布局、活根所有权与工作集采样口径：
  - 原仓包布局：`vendor/cosmokit/pac.at` 配合 `vendor/cosmokit/src/*.at` 入口可完成包级 A2R 构建（`rc=0`）；跨包 `dep cosmokit { path: "../vendor/cosmokit" }` 与 `tests/*.at` 入口在当前 Auto A2R 前端均返回 `Text/source.unsupported`，已依设计 §4 登记于 `index.toml` `[gaps]` 并在 `test_v01` 实测包内消费者布局构建。
  - 正常生命周期与防悬垂句柄：`misc.at` 新增 `_js_slot_gen` 代际计数（`alloc_container` 复用递增值、`assert_handle_alive` / `unbox_js_val` / `same_ref` / `js_handle_is_live` 拒绝旧句柄读取复用槽位），新增 `_js_root_scopes` 与 `js_root_scope_enter`/`pin`/`exit`、`js_heap_safepoint`、`js_heap_set_auto_gc`、`js_heap_gc_runs`，并在 `js_heap_collect_internal` 补齐 `ACC_GET_CONST` 访问器、`proto`、`ArrayBufferView -> backing`、数组与 volatile 写闭包全边可达。
  - 内存采样分离：TS 与 Auto `TRACE` 仅保留双端可比观测（`retained_ok_after_rounds`、`retained_ok_after_leak_cleanup`、`cross_consumer_shared_ok`、`positive_leak_detected`，移除 `flat_live: true` / `slots_reused: true` 常量），Auto 原生另出 `LIFECYCLE_METRICS`（含 `accounting_ok` 逐轮核对 `alloc - reclaim == live`），并由 `test_v04` 通过 Windows 64 位 `psapi.GetProcessMemoryInfo` 实采活进程 `warmup` / `round1`..`round3` / `leak_retained` / `post_release` 的 `WorkingSetSize` 与 `PrivateUsage`。
- 2026-12-14，stage: review (T-06)：独立复审提交 `af1a15f80e8c9f1160dd49e7ee0a481c85720a9d`（[复审报告](../../reviews/017-dsh-package-lifetime.md)），`outcome: pass`，`blocking_findings: 0`；`check-source`/`compare` `010/003/009` 全通、`unittest` `017/010/011` `13/13 OK`、`$env:TEMP` 双消费者交错无 `js_heap_collect` 实测 `rec_a=1, slot_reused=true, a_live_after_reuse=false, same_ref_after_reuse=false, trap:LangError`。
- 2026-12-14，stage: merge (T-07)：发布[交付报告](../../reports/017-dsh-package-lifetime.md)，更新路线回标与归档，经 `wt-guard` + `rebase main` + `wt-guard` + `--ff-only` 合入主分支并完成落地复验。

## 10. 待澄清事项

根追踪涉及 Auto 运行时所有权时单独在上游验证，禁止绕过 ObjectCycle 或把无效引用访问包装为默认值。T-01 负责人以真实调用结果和失败诊断决定放行范围，影响契约时先修订计划。
