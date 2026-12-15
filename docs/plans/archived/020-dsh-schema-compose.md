---
plan_id: PLAN-020
status: archived
feature_name: 容器、组合、写回与类型转换
author: [Codex]
created_at: 2026-12-14
updated_at: 2026-12-15
plan_revision: 1
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-020 · 容器、组合、写回与类型转换

## 0. 变更摘要

R2-B，前置为 PLAN-019 已复审并落地。按原始调用顺序实现 array、dict、tuple、object、union、intersect、transform 和日期、正则、缓冲区组合构造。

## 1. 目标

- 各容器按原顺序处理键和槽。
- 转换、写回、分支选择及异常行为完整。
- 三个组合工厂和错误变体通过。

## 2. 架构方案

vendor/schemastery/src/index.ts 的 324～332、596～638、758～873、878～923 容器键分支、940～960 及对应类型。通过 CosmoKit 包级 API 取值，TS 与 Auto 消费相同输入图，比较返回值、输入变化、引用和异常路径。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/schemastery/src/index.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/schemastery/src/index.ts`，blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`。
- property 可能改写原输入，union 逐分支尝试，intersect 强制内部严格求值。transform 默认会调用两次 callback。date、regExp、arrayBuffer 都依赖 union 与 transform。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. 按 018 工厂补 inner、sKey、list、dict、constructor、callback、bits 和默认容器，保留 set/push 原地返回、格式器及对象可选标记。property 增加实际键和索引路径，只在 adapted !== undefined 时写回。autofix 出错删除原键并返回默认值，volatile 特例交 022。

2. array 有非空 inner.default 时跳过 min，仍执行 max，map 保留空洞。dict 先解析键，strict 时跳过非法键，改名时复制并删旧键。tuple 严格模式截取，非严格保留尾部。object 按定义顺序处理，区分缺失与已有空值，非严格补充未知字段。

3. union 采用首个成功结果，全部失败按 RC 生成消息。intersect 的分支使用 strict=true，保留空列表、类型冲突与对象合并先到优先。补缺省值沿首个 intersect 子项追溯。transform 先严格解析 inner，preserve=true 调一次，否则依次处理 result 与 adapted（缺省原值）。

4. date、regExp 与 arrayBuffer 复用上述组合器。分别覆盖已有实例、字符串解析、非法输入、共享缓冲区和非零偏移视图。格式器括号与原始异常路径逐字比较。

### 文件与接口

以 `vendor/schemastery/src/index.at` 为实现入口，向 018 的同源 index.toml 增加本计划负责的符号和分支。在 `upstream/dsh.lock` 和 `tools/dsh/verify.py` 的 PLAN_SPECS 注册 020，新增 `tools/dsh/probes/schema-compose.ts`、配套类型探针和 `vendor/schemastery/tests/schema-compose.spec.at`。新增 `tests/test_dsh_020_schema_compose.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：将“区分返回结果、输入变更与回调次数”从待移植更新为已覆盖的源码段、分支和用例（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 020 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 020 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_020_schema_compose.py
```

- V-01 同一数组在 inner 有无默认值时比较 min/max，稀疏槽和 tuple 尾项同时比较。dict 对非法键、键改名和冲突验证返回与原件；用 set/push 观察返回对象身份。
- V-02 object 输入 {n:3}，转换闭包每次将当前调用次数加到输入，默认输出 {n:4}、原件变成 {n:5}、调用 2 次。preserve=true 只调用一次。adapted=0 必须回写，undefined 不回写。
- V-03 对 autofix、未知字段、嵌套路径、union 失败后再成功及全部失败、intersect 冲突和空表逐项断言。记录每次分支观察到的原件，禁止提前深拷贝掩盖变更。
- V-04 将 date、regExp、arrayBuffer 与 015 的真实输入串联。去掉第二次回调、错误传播 strict、强制覆盖同名字段或视图误取整块必须失败。

- V-05 回归 008、009、018、019、020。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 各容器按原顺序处理键和槽（V-01）。
- AC-02 转换、写回、分支选择及异常行为完整（V-02、V-03）。
- AC-03 三个组合工厂和错误变体通过（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-020/auto-musk`，分支 `plan-020-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 PLAN-019 已复审并落地。冻结元组表示、回调副作用、strict 传递和回写时点。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，编写表驱动容器样例及记录原件、结果和调用序列的探针，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现 property、merge、组合求值与转换工厂，接入日期、正则和 Binary。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，按定型的 property 接口补 tuple 尾部和空容器分支，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。使用有状态闭包和冲突键独立复验，核查自适应写回和错误顺序。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-020 r1，outcome: pass，next: 确认 019 落地后进入 work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-15，stage: work (T-01..T-05)，`plan-020-dev`：完成 `cosmokit.index`（`JsVal.of_date_ms64`/`date_ms64`/`parse_iso_date` + `clone`/`deepEqual` 64 位时间戳保留）与纯 Auto `schemastery`（`ResolveFrame` 栈式求值器解决 `impl FnMut` 跨递归容器/循环所有权转移、`array`/`dict`/`tuple`/`object`/`union`/`intersect`/`transform`/`date`/`regExp`/`arrayBuffer`/`set`/`push`/`property`/`merge_objects`），通过 `check-source 020`（14 符号）、`compare 020`（4 cases / 14 traces、`type_probe=0`、`engine=="a2r"`、`legacy_dispatches==0`）、`test_dsh_020_schema_compose.py`（4/4 OK，含 TS 3 反例、Auto 跨包正反例与 4 项 V-04 变异负控）与 V-05 全量回归，准备进入 T-06 独立复审。
- 2026-12-15，stage: review (T-06)，commit `bdd43387a64b372705c56623a7d12f966e7fe81f` / r1，outcome: pass，`blocking_findings: 0`（独立复审报告 [`docs/reviews/020-dsh-schema-compose.md`](../reviews/020-dsh-schema-compose.md)：重放 `008/009/018/019/020`、`test_dsh_020_schema_compose.py` 4/4 OK、`$env:TEMP` 两套独立消费者实测 `engine=="a2r"` / `legacy_dispatches==0`）。
- 2026-12-15，stage: merge (T-07)：发布交付报告 [`docs/reports/020-dsh-schema-compose.md`](../reports/020-dsh-schema-compose.md)，回标路线与设计 `SD-01`，归档 PLAN-020 并准备变基合入 `main`。

## 10. 待澄清事项

当闭包共享状态、异常捕获或别名写回无法表达时，先以两次回调最小样本定位问题。保持输入图和执行次数可观测。T-01 负责人以真实调用结果和失败诊断决定放行范围，影响契约时先修订计划。
