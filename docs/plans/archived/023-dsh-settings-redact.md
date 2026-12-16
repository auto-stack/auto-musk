---
plan_id: PLAN-023
status: archived
feature_name: 配置脱敏与 Schemastery 跨包签收
author: [Codex]
created_at: 2026-12-14
updated_at: 2026-12-16
plan_revision: 1
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
  - goal-security
---

# PLAN-023 · 配置脱敏与 Schemastery 跨包签收

## 0. 变更摘要

R2-B，前置为 PLAN-022 已复审并落地。按 DSH 原始配置图复刻字段脱敏，接回第 67 行并对所有 17 个配置案例逐案复验。

## 1. 目标

- 值投影和位置记录符合实际来源。
- 真实跨包入口及负控可复验。
- 两套原测逐案等价，后续依赖明确。

## 2. 架构方案

packages/settings/settings/src/redact.ts:10～116 → packages/settings/settings/src/redact.at，并通过已移植的 Schema 和 Config 消费。通过 CosmoKit 包级 API 取值，TS 与 Auto 消费相同输入图，比较返回值、输入变化、引用和异常路径。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/packages/settings/settings/src/redact.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `packages/settings/settings/src/redact.ts`，blob `981e6731940b259c90125abca69b0cd262f3842b`。
- settings 包清单 blob 79548432757e3adb07baedf3bbc7c3d689783950。packages/settings/settings/tests/redact.spec.ts 的 blob 为 60e732adf56b03f0ce88427498f85c683eb6a946，9 案通过 ../src/index.ts 取导出。scripts/volatile-config.spec.ts:67 直接导入 redact.ts。二者分别测量。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. 对应 SchemaNode、RedactedSecret、RedactedValue、isRecord、walk 和 redactSecrets。仅用构造的无敏感值样本。role=secret 优先取代整个节点，set 取决于是否 undefined，保留 null、false、空串与未给字段的区别。

2. object 保留未知键，同时遍历所有声明位置，即使未设置。dict 和 array 只遍历实际条目，数组下标转换成字符串。错误容器类型、关系表缺失和未知节点按 RC 返回。union 与 intersect 将每个分支依次施加到当前结果，transform 查看 inner。

3. 按 JSON.stringify(path) 的键保留第一次出现顺序并对 set 取或。记录未设置的声明位置。核对原件未被修改和实际复制范围。分别验证直接入口与原测试里的包重导出路径；只移植对应导出所需的接线，其他 settings 能力后续安排。

4. 校验第 67 行在原 Schema.toJSON 往返后的字段和结果。既有 verify.py 单 spec 能力可按文件分两次报告再聚合，核对完整案名与来源。更新 volatile.toml、types.toml、index.toml 的当前去向记录，保留每次历史归属。按运行时导入复核下一批 Cordis 依赖。

### 文件与接口

以 `packages/settings/settings/src/redact.at` 为实现入口，新建 `upstream/maps/packages/settings/settings/src/redact.toml`。在 `upstream/dsh.lock` 和 `tools/dsh/verify.py` 的 PLAN_SPECS 注册 023，新增 `tools/dsh/probes/settings-redact.ts`、配套类型探针和 `packages/settings/settings/tests/settings-redact.spec.at`。新增 `tests/test_dsh_023_settings_redact.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：将“9 个脱敏原测、完整 17 项配置原测与下批依赖”从待移植更新为已覆盖的源码段、分支和用例（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 023 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 023 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_023_settings_redact.py
```

- V-01 用合成的 block.apiKey 和 title。原件保留字段，输出只有公开 title，secrets 只有 path=['block','apiKey']、set=true。对空值、缺值、父容器缺失和整容器 role 重放。
- V-02 覆盖对象、字典、数组、联合、交集、转换及错误容器。验证带点的单键和分段路径不碰撞。重复路径首序稳定且 set 取或，连续两次调用没有残留。
- V-03 从真实包入口运行 9 个 settings 原测，从直接入口跑第 67 行。替换为只认首个分支、错误判断真假值、抹去未知字段或原地删键的变体都必须失败。
- V-04 分别保存 9/9 和 17/17 的双端逐案记录，按名称查重。确认 022 第 99 行使用真实 Config。交付后续 Cordis 的运行与类型依赖表，标出 utils、六文件运行环、service、index 及 scripts/cordis-core-lifecycle.spec.ts 的入口。

- V-05 回归 001～010、018～023，另重跑 011～017 新增单测。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。另运行 `python -B -m unittest discover -s tests -p "test_dsh_*.py"`。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 值投影和位置记录符合实际来源（V-01）。
- AC-02 真实跨包入口及负控可复验（V-02、V-03）。
- AC-03 两套原测逐案等价，后续依赖明确（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-023/auto-musk`，分支 `plan-023-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 PLAN-022 已复审并落地。核对两个测试文件的实际导出路径、完整案名和本地合成输入，冻结两份独立报告格式。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，逐项移植 9 个脱敏用例和第 67 行的 JSON 往返样本，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现结构遍历、顺序去重及重导出，打通同一配置图的双端测试。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，按 T-03 的路径接口补数组和字典的脱敏遍历，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。用缺字段、重复声明、多分支和冻结原件独立重放，核对报告未用 TS 通过代替 Auto 覆盖。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-023 r1，outcome: pass，next: 确认 022 落地后进入 work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-16，stage: work (T-01..T-05)，`plan-023-dev`：完成纯 Auto `packages/settings/settings/src/redact.at`、`src/index.at`（最小脱敏桶重导出，其余运行时成员显式登记延迟）与 `pac.at`（依赖 `cosmokit` 与 `schemastery` 包，零 `use.rs`、零 `extern "C"`），保持 `role='secret'` 优先、未知键保留、缺父容器与错容器透传、`null`/`false`/`""`/`0` vs `undefined`、`union`/`intersect`/`transform` 全分支顺序折叠及 `JSON.stringify(path)` 首序防点号碰撞去重（`set` 取或）；注册 `redact.toml`、`[leaves."023"]`、`PLAN_SPECS["023"]` 并闭合 `volatile.toml`/`types.toml`/`index.toml` 的 `scripts/volatile-config.spec.ts` 全 17/17 归属（`1 + 2 + 13 + 1 + 0 = 17` 零重复计数），同步更新 `test_dsh_010`/`011`/`017` 中已闭合的总数断言；通过 `check-source` & `compare` 全部 16 项（`001..010`, `018..023`，其中 `023` `vitest=9/9`、`auto_cases=4`、`traces=5`、`type_probe=0`、`engine=="a2r"`、`legacy_dispatches==0`，`022` `vitest=17/17` 分列核验无重名）以及全量 `python -B -m unittest discover -s tests -p "test_dsh_*.py"`（**124/124 OK**, `10474.407s`）。已完成 R3 Cordis 依赖盘点。
- 2026-12-16，stage: review (T-06)，commit `7e55c75` (`plan_revision: 1`)：独立复审通过（[`docs/reviews/023-dsh-settings-redact.md`](../reviews/023-dsh-settings-redact.md)），`outcome: pass`，`blocking_findings: 0`；重放 `check-source 023`/`010`/`022`、`compare 023`、`test_dsh_023_settings_redact.py`（`4/4 OK` in `694.469s`）、`010`/`011`/`017` 账本更新校验与 `$env:TEMP` 外部消费者探针全通过。
- 2026-12-16，stage: merge (T-07)：发布交付报告 [`docs/reports/023-dsh-settings-redact.md`](../reports/023-dsh-settings-redact.md)（含 R3 Cordis 依赖与入口交接表），回标 `docs/roadmaps/native-harness.md`（R2-B 全部收官）与 `docs/designs/014-native-harness.md`（`SD-01`），归档至 `docs/plans/archived/023-dsh-settings-redact.md`，执行 `wt-guard.ps1`、变基与 `--ff-only` 合入及落地复验。

## 10. 待澄清事项

settings 桶入口若依赖未移植模块，先核实重导出所需最小闭包。直接导入只能证明模块级行为，入口未验时分开记录。T-01 负责人以真实调用结果和失败诊断决定放行范围，影响契约时先修订计划。
