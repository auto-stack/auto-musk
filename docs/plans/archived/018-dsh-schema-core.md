---
plan_id: PLAN-018
status: archived
feature_name: Schemastery 构造、解析与标准验证接口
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

# PLAN-018 · Schemastery 构造、解析与标准验证接口

## 0. 变更摘要

R2-B，前置为 PLAN-017 已复审并落地。建立与 RC 相同的可调用 Schema 身份、注册表、基础类型关系和同步验证结果。以 any 与可自定义的 resolver 跑通完整核心路径。

## 1. 目标

- 可调用实例和真实包路径可验证。
- 默认值、二元返回和两类错误准确分流。
- 完整类型分工表与消费端正反例可追踪。

## 2. 架构方案

vendor/schemastery/src/index.ts 的 1～308、460～463、485～487、511～555、649～651、875～923 和 default 导出，分段移植至 index.at。通过 CosmoKit 包级 API 取值，TS 与 Auto 消费相同输入图，比较返回值、输入变化、引用和异常路径。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/schemastery/src/index.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/schemastery/src/index.ts`，blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`。
- Schemastery 3.19.0 单一实现文件共 962 行。vendor/schemastery/package.json 的 blob 为 35dbac2ac00fc696de88a93bc15e2d926a62f6af，LICENSE 与已核 CosmoKit 一致（9fdec8c979b135b9433ad31949828f42a8eaa8a6）。运行时只导入 CosmoKit，@standard-schema/spec 为类型导入。Cordis fiber.ts:50 的 resolveConfig 消费同步 ~standard.validate。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. 按 8～207 行建立公开类型与后续符号分工表。对应 Schema、Schemastery.Static、Options、Meta、From、TypeS/TypeT、SchemaMode/SchemaOutput、SetRequired 和 Resolve 的二元返回。保留无第二项、显式 undefined 与实际 adapted 的区别。类型负例必须同时检查 TS 和实际 Auto 消费端。

2. 先验证包级调用者能同时导入两个同名 index.at 及其依赖。使用真实模块名与导出身份。保留 kSchema、kValidationError 全局协议键、模块共享递增 uid、不可枚举性、函数调用取第 0 项、绑定 toString 和元数据初始化。refs/字符串回调还原归 021，volatile 的位置检查与包装归 022。

3. 实现 extend、resolvers、formatters、defineMethod 公共构造及 any。保留 resolve 的无 schema 直返、ignore、required、克隆默认、缺解析器和 loose 捕获边界。ignore 在可空/默认之前，loose 只处理 resolver 抛错。intersect 与 lazy 特例在 020、021 补齐。使用预期类 marker 判 ValidationError，保留原始 options.path。

4. 扩展 011 入口，使隔离 RC 通过真实包映射解析 @deepseek-ai/cosmokit，记录解析文件；使用冻结 TS 编译器或支持声明与 namespace 的临时执行器。Auto 不依赖 Node。018～022 每片追加同源映射与测试，不在已通过切片中替换实现或预填结果。

### 文件与接口

以 `vendor/schemastery/src/index.at` 为实现入口，新建 `upstream/maps/vendor/schemastery/src/index.toml`。在 `upstream/dsh.lock` 和 `tools/dsh/verify.py` 的 PLAN_SPECS 注册 018，新增 `tools/dsh/probes/schema-core.ts`、配套类型探针和 `vendor/schemastery/tests/schema-core.spec.at`。新增 `tests/test_dsh_018_schema_core.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：将“从公开 Schema 入口完成调用与错误分流”从待移植更新为已覆盖的源码段、分支和用例（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 018 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 018 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_018_schema_core.py
```

- V-01 任意值传 any，直接调用与 resolve(...)[0] 身份相同。两个调用者生成的 uid 单调、非枚举，解构 toString 后仍可调用。自定义 resolver 返回 [7,0]，取值与二元结果须区分。
- V-02 同一对象默认值两次解析互不污染。ignore 先于 required。对缺失必需值，~standard 返回 vendor=schemastery、version=1 且 issues 消息为 missing required value。无 path 和空数组分别比对。
- V-03 路径含字符串和数字时检查 $.items[0] 及原路径数组，symbol 逐字核对。伪造同名普通异常必须向上传播。自定义 resolver 抛错时分别测试 loose 开关；找不到 resolver 时不能吞错。
- V-04 用跨包消费编译验证静态与实例方法、类型和回调参数。分别篡改第二个 index 的导入来源、用名字判断错误、吞掉 adapted，均应被拒绝。

- V-05 回归 010、018。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 可调用实例和真实包路径可验证（V-01）。
- AC-02 默认值、二元返回和两类错误准确分流（V-02、V-03）。
- AC-03 完整类型分工表与消费端正反例可追踪（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-018/auto-musk`，分支 `plan-018-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 PLAN-017 已复审并落地。先用独立 Auto 调用者证明同名模块隔离、可调用对象、同步异常与双返回。确定共享上下文及所有权。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，准备 uid、错误路径、ignore、required 和回调顺序探针，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现构造器、extend、resolve 主干、any、标准接口及真实跨包构建。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，按冻结接口补错误路径的文本格式化，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。从新包只通过公开入口消费，独立注入普通错误及跨模块 ValidationError。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-018 r1，outcome: pass，next: 确认 017 落地后进入 work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-15，stage: work (T-01～T-05)：完成 `PLAN-018` 设计 §4 语言能力缺口补齐与 Schemastery core 实现：
  - Auto 多包 `pac.at` `dep` 补齐：`auto-lang` (`7a3090417d`) 与 `auto-man` (`0ad75870c7`) 落地 `transpile_multi_package_rust` 与 `discover_project_with_deps`，支持 `dep "cosmokit" { path: "../cosmokit" }`、菱形/传递依赖及同名模块 (`src/index.at`) 隔离编译，已合入各自 `master` 并重编译 canonical `auto.exe`。
  - Schemastery core 纯 Auto 实现（`vendor/schemastery/pac.at`、`vendor/schemastery/src/index.at`）：仅从 `cosmokit.index` 导入，零 `use.rs`/FFI；实现 `Schema` 全局 `uid` 注册、`Schema.extend` 同名覆盖与方法分流、`Schema.resolve`（`ignore`/`required`/`loose`/`default` 与 `[adapted]` 双返回 `ResolveResult`）、`Schema.any`、`schema_callable`/`schema_bind_to_string`、`ValidationError`（`Symbol.for("ValidationError")` 跨模块身份校验、路径片段格式化 `Symbol` -> `[Symbol(Symbol(...))]`、`take_thrown_error`）及 `~standard` 校验接口。
  - 验证与负控：`tools/dsh/verify.py` 扩展 RC ESM loader、TypeScript `tsconfig.typeprobe.json`、跨包 staging 消费回执与 `[package_imports]` 桶约束校验；`check-source 018`、`compare 018`（含独立消费者包 `schema_core_consumer_b`）及 `tests/test_dsh_018_schema_core.py`（4/4，含 3 项 V-04 变异负控与 TS/Auto 类型正反控）全绿；`SD-01` 已更新。
- 2026-12-15，stage: review (T-06)：独立复审提交 `7b7c1ffc5e8eb60b856419e3fc58078a76c6ba91`（[复审报告](../../reviews/018-dsh-schema-core.md)），`outcome: pass`，`blocking_findings: 0`（含 2 项非阻塞提示）；`check-source`/`compare` `010` 与 `018`、`unittest` `010/018` (`9/9 OK`) 全通；`$env:TEMP` 全新独立外部消费者包实测 `PROBE_A`（伪造普通对象不被误识并重抛）与 `PROBE_B`（跨模块 `Symbol.for("ValidationError")` 识别并输出 `$.ext[1] foreign boom`、`engine=="a2r"`, `legacy_dispatches==0`）全绿。
- 2026-12-15，stage: merge (T-07)：发布[交付报告](../../reports/018-dsh-schema-core.md)，更新 `SD-01` 与路线图回标，归档至 `docs/plans/archived/018-dsh-schema-core.md`，经 `wt-guard` + `rebase main` + `wt-guard` + `--ff-only` 合入主分支并完成落地复验。

## 10. 待澄清事项

若现有自动构建把不同包的同名文件摊平成一个模块，先收集冲突并解决真实包接线。可调用值、异常与泛型表达是前置决策，禁止用 Python 代替求值。T-01 负责人以真实调用结果和失败诊断决定放行范围，影响契约时先修订计划。
