---
plan_id: PLAN-022
status: archived
feature_name: Volatile 位置检查与真实 Config 联验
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
---

# PLAN-022 · Volatile 位置检查与真实 Config 联验

## 0. 变更摘要

R2-B，前置为 PLAN-021 已复审并落地。以真实 Schema 和 Config 贯通冻结、包装、重建、类型与错误路径，逐案核对原先 004、009 的交接。

## 1. 目标

- Config 默认与只读类型路径真实可用。
- 七种拒绝与递归场景准确。
- 16 案与源码去向可追溯，余项单列。

## 2. 架构方案

vendor/schemastery/src/index.ts 的 245～250、480～509、515～530、640～647、758～770 和全部模式相关类型。通过 CosmoKit 包级 API 取值，TS 与 Auto 消费相同输入图，比较返回值、输入变化、引用和异常路径。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/schemastery/src/index.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/schemastery/src/index.ts`，blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`。
- scripts/volatile-config.spec.ts 的 blob 为 75d2a5f1f60df22d26f7b74b82c318be31cdb170，fixture 为 scripts/volatile-config.fixture.ts，blob a10df387fd81d31f0380f6a6ed41d3b838485fca。完整文件展开 17 案，第 67 行还依赖 settings 的 redactSecrets，归 023。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. volatile 重复包装抛 TypeError。校验先于 ignore、缺省和数据读取，seen 的键是 (Schema 身份, blocked)，同一个节点允许在两个状态被访问。dict 固定字段透传嵌套状态，sKey、inner、list 进入受限路径，key 占位符、星号及列表下标必须与原始 path 类型一致。

2. 解析 volatile 时复制 schema 并关闭内层 volatile 标志，按同 options、strict 递归，通过 createVolatile 包装结果，保留 adapted。快照失败改为带原 path 的 ValidationError。lazy 的 inner 真正生成后带 blocked 再检查；autofix 对 volatile 默认值重新包装。

3. 移植 scripts/volatile-config.fixture.ts 中 Config 的 fixed、title、optional、nested.count 与 group.list，检查 4 种模式的 required/default/volatile 类型传播。使用 TS 类型检查及 Auto 消费程序的编译正反例，单独验证 009 原先只做比较器探针的第 99 行。

4. 按 Vitest JSON 展开全名分配去向。第 10、32、59、76、85、99、121、133、146 行九案和第 48～54 行七案合计 16。第 67 行在本片只测恢复的 role，与 023 共同完成。004/009 计入并集，不再简单相加。

### 文件与接口

以 `vendor/schemastery/src/index.at` 为实现入口，向 018 的同源 index.toml 增加本计划负责的符号和分支。在 `upstream/dsh.lock` 和 `tools/dsh/verify.py` 的 PLAN_SPECS 注册 022，新增 `tools/dsh/probes/schema-volatile.ts`、配套类型探针和 `vendor/schemastery/tests/schema-volatile.spec.at`。新增 `tests/test_dsh_022_schema_volatile.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：将“覆盖 volatile-config 的 16 项并核对第 99 行”从待移植更新为已覆盖的源码段、分支和用例（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 022 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 022 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_022_schema_volatile.py
```

- V-01 Config({}) 得 title=hello、optional=undefined、nested.count=1，simplify 为 null。检查 required 顺序、非法负数、autofix 和旧快照冻结。输入含稀疏数组和循环时核对存在位或路径错误。
- V-02 array、dict、union、tuple、intersect、transform、nested 七个拒绝分支即使输入缺字段也要触发。复用同一 volatile 子节点于 left 和 right 数组，先合法后违规仍报 $.right.*。交换遍历顺序再测。
- V-03 递归 lazy 树、无元数据节点、重复包装和整体数组/union 包装逐案双端对照。第 146 行 z.date().volatile() 失败保留 $.block.when。第 99 行必须实际执行 Config 两次并做完整严格比较。
- V-04 跑真实 scripts/volatile-config.spec.ts 并核对 17 个原始全名，保存 16 个具有 Auto 对照的明细。删掉 blocked 维度、提前 ignore 或把 absent 变成 null 的变体必须失败。检查 index.ts 962 行对应符号去向。

- V-05 回归 004、009、010、018～022。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 Config 默认与只读类型路径真实可用（V-01）。
- AC-02 七种拒绝与递归场景准确（V-02、V-03）。
- AC-03 16 案与源码去向可追溯，余项单列（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-022/auto-musk`，分支 `plan-022-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 PLAN-021 已复审并落地。冻结 17 项原测去向、类型期望和路径表示，确认真实 Config 依赖已接通。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，逐行移植 Config 与原始输入，保留 it.each 展开案名和期望，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现位置校验、模式类型及包装时序，连通快照、反序列化、lazy 与 autofix。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，按固定输入补七种 placement 和跨入口类型用例，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。用同一节点复用方案打破单一 visited 缓存，核对真实 Config 的构造、异常与类型证据。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-022 r1，outcome: pass，next: 确认 021 落地后进入 work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-16，stage: work (T-01..T-05)，`plan-022-dev`：完成 `vendor/schemastery/src/index.ts` 全文件收敛（`status = "ported"`），纯 Auto 落地 `Schema.volatile()`（重复包装抛 `TypeError`）、`SchemaMeta.volatile()`、`SchemaOptions.checked_volatile`、显式栈双态 `(schema, blocked)` `validate_volatile_schema`（`dict`、`sKey -> '<key>'`、`inner -> '*'`、`list -> String(index)` 提前校验于 `ignore` 与可空判断之前）、`FR_RESOLVE` phase 4 `create_volatile` 包装与去前导 `"TypeError: "` `ValidationError` 映射、`FR_OBJECT` autofix 重包装、`FR_LAZY` 惰性水合后 `blocked=true` 复检、`schema_simplify_impl` `is_volatile` 解包，及 `ModePlain`/`ModeDefined`/`ModeVolatile`/`ModeVolatileDefined`/`TypedSchema.call_volatile`；接回真实 `scripts/volatile-config.spec.ts` `17/17` Vitest 全 passed（16 项直接归属/联验 + 第 67 行 role 切片与 023 共担），`check-source 022`（6 符号）、`compare 022`（`vitest=17/17`、`auto_cases=4`、`traces=7`、`type_probe=0`、`engine=="a2r"`、`legacy_dispatches==0`）、`test_dsh_022_schema_volatile.py`（4/4 OK，含 TS↔Auto 真实 Config JSON 往返、TS/Auto 3+3 编译负控、V-04 三项变异负控）与 V-05 回归（`004,009,010,018..022` 全量 `check-source`/`compare` + 39/39 单测 OK）。
- 2026-12-16，stage: review (T-06)，commit `67f917d` (`plan_revision: 1`)：独立复审通过（[`docs/reviews/022-dsh-schema-volatile.md`](../reviews/022-dsh-schema-volatile.md)），`outcome: pass`，`blocking_findings: 0`；重放 `004,009,010,018..022` `check-source`/`compare` 与 `test_dsh_022_schema_volatile.py`（`4/4 OK` in `930.115s`）及 `$env:TEMP` 外部消费者（双序共享节点、真实 `Config`、`$.block.when`/`$.lazy` 路径与静态模式类型）。
- 2026-12-16，stage: merge (T-07)：发布交付报告 [`docs/reports/022-dsh-schema-volatile.md`](../reports/022-dsh-schema-volatile.md)，回标 `docs/roadmaps/native-harness.md` 与 `docs/designs/014-native-harness.md`（`SD-01`），归档至 `docs/plans/archived/022-dsh-schema-volatile.md`，执行 `wt-guard.ps1`、变基与 `--ff-only` 合入及落地复验。

## 10. 待澄清事项

原 spec 的 Cordis 类型导入使用冻结 RC。Auto 以已移植 Volatile 类型做等价消费，正式 Cordis 包重导出留后续联验。不得以 fixture 常量取代实际解析。T-01 负责人以真实调用结果和失败诊断决定放行范围，影响契约时先修订计划。
