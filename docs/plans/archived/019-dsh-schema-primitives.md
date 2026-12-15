---
plan_id: PLAN-019
status: archived
feature_name: 基础校验器、数值约束与 bitset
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

# PLAN-019 · 基础校验器、数值约束与 bitset

## 0. 变更摘要

R2-B，前置为 PLAN-018 已复审并落地。补齐原子类型的工厂、推断、约束、格式器和异常优先级。构造和求值共用 018 的服务。

## 1. 目标

- 类型推断、字面量与原型准确。
- 数值、字符串和 bitset 返回符合 RC。
- 编译负例和退化变体有效。

## 2. 架构方案

vendor/schemastery/src/index.ts 的 385～400、415～421、464～479、556～575、588～595、653～757、924～939 及 defineMethod 对应分支。通过 CosmoKit 包级 API 取值，TS 与 Auto 消费相同输入图，比较返回值、输入变化、引用和异常路径。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/schemastery/src/index.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/schemastery/src/index.ts`，blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`。
- RC 在注册表安装 never、const、string、number、boolean、bitset、function 和 is。字符串长度按 UTF-16，step 以 min 为起点，bitset 返回值可能带有写回字段。Schema.is 的原型链判断不同于 CosmoKit.is。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. 保留 Schema.from 的 nullish→any、原始字面量→required const、现成 Schema 身份、内建构造器和自定义构造器分派，未知对象报 TypeError。补齐 required、loose、default、min、max、step、role、pattern、extra 及相应 toString。role、extra 仅实现本片校验器调用所需的分支，完整元数据与共享关系由 021 复验。

2. 逐分支移植 checkWithinRange、decimalShift、isMultipleOf、natural、percent，先类型、再范围、最后步进。保留负 step 的绝对值、小数移位与科学计数路径。不能用误差容限代替原算法。字符串先匹配 source 和 flags 再判码元长度。

3. 实现 never、const、boolean、function、is。const 用 deepEqual 并返回定义时的值。is 的函数形式做实例判断，名称形式沿 prototype.constructor.name 逐层查找。bitset 仅接纳数字映射项，整数按位展开为键，数组保留输入次序和未知字符串；value 等于默认值时只返回第一项。

### 文件与接口

以 `vendor/schemastery/src/index.at` 为实现入口，向 018 的同源 index.toml 增加本计划负责的符号和分支。在 `upstream/dsh.lock` 和 `tools/dsh/verify.py` 的 PLAN_SPECS 注册 019，新增 `tools/dsh/probes/schema-primitives.ts`、配套类型探针和 `vendor/schemastery/tests/schema-primitives.spec.at`。新增 `tests/test_dsh_019_schema_primitives.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：将“数值步进、输入类型和二元结果逐项一致”从待移植更新为已覆盖的源码段、分支和用例（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 019 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 019 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_019_schema_primitives.py
```

- V-01 Schema.from(null)、现成 schema、字符串字面量、String、Boolean、自定义构造器和普通对象分别验证。伪造同名对象与原型链正反对照。验证 never 的空值和非空错误。
- V-02 min(0.1).step(0.2) 接受 0.3，拒绝 0.2。检查负步长、0、科学计数、上下界、natural 和 percent。字符串含非 BMP 字符，令 pattern 与长度同时失败，核对错误次序。
- V-03 bits={a:1,b:2} 输入 ['a','x'] 返回 [1,['a','x']]，0 默认返回 [0]。数字 3 展开键次序，重复键、非字符串元素与非数字定义项逐一验证。const 对象须返回原定义身份。
- V-04 双端编译合法与错误类型，变体从零起步、把数字 0 当 false、丢掉 adapted 或正则 flags，分别应触发失败。

- V-05 回归 006、007、009、018、019。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 类型推断、字面量与原型准确（V-01）。
- AC-02 数值、字符串和 bitset 返回符合 RC（V-02、V-03）。
- AC-03 编译负例和退化变体有效（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-019/auto-musk`，分支 `plan-019-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 PLAN-018 已复审并落地。先定型 Number、正则 flags、原型与构造器身份及错误优先级。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，准备浮点、位集合和推断正反例并记录 RC 逐项 result 元组，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现 from、校验器、数值算法、基础元数据及格式器，沿用 018 注册。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，按已核准的数值和错误接口补 boolean、never 与 bitset 的数据用例，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。独立复验小数移位、伪构造器和对象身份，检查默认和非默认的元组长度。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-019 r1，outcome: pass，next: 确认 018 落地后进入 work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-15，stage: work (T-01～T-05)：完成 `PLAN-019` 基础校验器、数值约束、ECMA RegExp、构造器原型与 `bitset` 实现：
  - `cosmokit` 增量扩展（`vendor/cosmokit/src/{misc.at,index.at}`）：因 `A2xDyn` 不含 `f64` 变体，在 `misc.at` 新增 `_js_floats: List<f64>` 存储精确 IEEE-754 浮点（`JS_FLOAT`/`JS_POS_INF`/`JS_NEG_INF`），新增 `of_ctor`/`js_builtin_ctor`/`js_new_ctor`/`js_get_prototype_of`/`js_instanceof`（GC 惰性根保护），以及 `OBJ_REGEXP` `source`/`flags` 存取以支持 `cosmokit.index.pick`；全由 `cosmokit.index` 导出。
  - Schemastery 原语与算法（`vendor/schemastery/src/index.at`）：实现 `schema_from`/`never`/`const`/`string`/`number`/`natural`/`percent`/`boolean`/`bitset`/`function`/`is`，`min`/`max`/`step`/`role`/`pattern` 元数据，`check_within_range`、`decimal_shift`、`is_multiple_of`（精确十进制移位与科学计数路径，无 epsilon 近似）、纯 Auto 回溯 ECMAScript RegExp 引擎（支持 `i/m/s/u/y` 与 UTF-16 码元长度）、以及 32 位 `i64` 防溢出位运算；`Schema.from_options` 对齐 `meta` 假值初始化。
  - 探针与实测边界：隔离 RC 实测 `Object.create(null)` 触发 `TypeError: Cannot convert object to primitive value`，`Schema.from` 在 TS 类型层面返回 `'plain'` 模式；`compare 019` 全 3 案 11 步 `first_diff=null`；`SD-01` 已更新。
- 2026-12-15，stage: review (T-06)：独立复审提交 `ceee3c4ae67a2980ba3ef472b243ca1727af31bb`（[复审报告](../../reviews/019-dsh-schema-primitives.md)），`outcome: pass`，`blocking_findings: 0`（含 2 项非阻塞提示）；`check-source`/`compare` `006`/`007`/`009`/`010`/`018`/`019` 全通，`unittest` `006`/`007`/`009`/`018`/`019` (`28/28 OK`) 全通；`$env:TEMP` 独立外部消费者包实测 `PROBE_A`～`PROBE_D`（`decimal_shift`/`is_multiple_of`/负步长/`1e-7`/伪构造器/`const` 身份/`bitset` 1/2 元组，`engine=="a2r"`, `legacy_dispatches==0`）全绿。
- 2026-12-15，stage: merge (T-07)：发布[交付报告](../../reports/019-dsh-schema-primitives.md)，更新 `SD-01` 与路线图回标，归档至 `docs/plans/archived/019-dsh-schema-primitives.md`，经双次 `wt-guard` + `rebase main` + `--ff-only` 合入主分支并完成落地复验。

## 10. 待澄清事项

正则、浮点文本或位运算缺口先查标准库。与 JavaScript 语义有差异的表达式使用独立探针，禁止只覆盖可直接通过的模式。T-01 负责人以真实调用结果和失败诊断决定放行范围，影响契约时先修订计划。
