---
plan_id: PLAN-016
status: archived
feature_name: clone 身份缓存、访问器与 URL 比较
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

# PLAN-016 · clone 身份缓存、访问器与 URL 比较

## 0. 变更摘要

R2-A 补差，前置为 PLAN-015 已复审并落地。使克隆和深比较在真实访问器、共享图、环及规范化 URL 上与 RC 一致。

## 1. 目标

- 引用缓存保持算法与图形关系。
- 访问器和 URL 在真实消费者可观察。
- 历史两条原测及变体重放通过。

## 2. 架构方案

vendor/cosmokit/src/types.at、misc.at。保留既有对外调用入口。先复现原偏差，再检查修复与故意退化的行为。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/types.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/cosmokit/src/types.ts`，blob `0aab4420c16776750ae4c5891ec3d6c3a1a8231b`。
- clone_with_refs 通过 find_int_idx 线性查找。clone-equality.spec.at:81、136 的 getter_calls 初始为 0，未绑定真实回调。normalize_url_href 的 ASCII 范围见 009 报告，实测 IPv6 等价输入不同。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. 按 RC 的 Map 和 Set 语义实现引用缓存和祖先集合，先登记再递归，祖先在退出时释放。普通对象保留原型、全部键、数据/访问器描述符，特殊对象先于 refs 处理。复用 012 核准的身份和哈希能力。

2. 使用能被正常读取调用的 getter/setter 观察实际执行次数、this 和返回值。复制描述符不得求值，克隆后访问须使用副本为接收者。保留共享函数引用，覆盖 getter 抛错和非枚举 symbol。

3. 核对 URL 构造器输出 href 再进入 deepEqual。补 IPv6 压缩、默认端口、国际域名和路径边界。优先复用 Auto 标准库 URL 解析，记录与冻结 Node 的差异。类实例、RegExp、日期、二进制与 Volatile 各走原比较分支。

### 文件与接口

复用原编号 009 对应的 `upstream/maps/vendor/cosmokit/src/`、`tools/dsh/probes/` 与 `vendor/cosmokit/tests/`；修改原验证条目并记录补差计划号。复用现有锁和产品入口。新增 `tests/test_dsh_016_graph_fidelity.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：把本轮识别的“恢复对象图成本、访问器调用和 URL 规范化”从待补证据更新为实测范围，保留原交付记录（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 009 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 009 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_016_graph_fidelity.py
```

- V-01 克隆含重复节点的环形图，检查副本内部共享且与原件隔离。全异链与宽图统计缓存候选比较次数，去掉线性扫描。控制组恢复线性查找后成本检测应失败。
- V-02 构造可枚举与隐藏访问器。克隆结束读取次数为 0，首次正常读取为 1，接收者指向副本。再写入并验证原件和副本的独立状态。改成只复制静态 ID 的空实现必须失败。
- V-03 严格比较 https://[0:0:0:0:0:0:0:1]/ 和 https://[::1]/ 为真，bücher.example 与 xn--bcher-kva.example 同协议同路径等价；不同端口、路径、协议必须可区分。
- V-04 重放 volatile-config.spec.ts 第 99 和 133 行，以及独立同构环、共享无环图、数组尾空洞。第 99 行的真实 Config 构造在 022 签收。

- V-05 回归 003、004、008、009、010。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 引用缓存保持算法与图形关系（V-01）。
- AC-02 访问器和 URL 在真实消费者可观察（V-02、V-03）。
- AC-03 历史两条原测及变体重放通过（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-016/auto-musk`，分支 `plan-016-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 PLAN-015 已复审并落地。确定可执行描述符、跨模块引用与 URL 能力归属。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，生成配对 URL、稀疏图和宽图基准，增加 getter 可观察计数用例，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现缓存、可执行描述符和 URL 规范化，保持首遇顺序和异常传播。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，仅补已冻结的 URL、属性和图结构样例，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。用 getter 的实际副作用、相同内容不同身份及 IPv6 复验。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-016 r1，outcome: pass，next: 确认 015 落地后进入 work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-14，stage: work (T-01)：核验 Auto 标准库与编译器能力：
  - `auto-lang/stdlib/ace/std/url.at` 仅提供百分号编码与路径拼接，`parse -> Url` 尚标 `NAMED PENDING`，故在 `vendor/cosmokit/src/misc.at` 以纯 Auto 实现 `normalize_ipv6_host`（RFC 5952 + IPv4 嵌入）、`normalize_domain_host`（RFC 3492 Punycode + ASCII/Latin-1 大小写折叠）、端口校验与路径段保留（非目标：完整 UTS#46 Bidi/ContextJ 字符表与任意非 ASCII 查询/路径自动转义）。
  - Auto A2R 当前不支持 `List<fn(...)>`（`source.syntax`）、结构体 `fn` 字段（`source.unsupported`）、`fn` 装入 `dynamic`（`verify.dyn-cast`）及闭包捕获可变/`dynamic` 变量（`source.closure-capture-unsupported`），故在 `misc.at` 通过 `_js_accessors` 模块级可执行注册表（`register_getter_backing` / `register_setter_backing` / `register_getter_throw` / `register_getter_const`）结合 `JsVal.get_prop_with_receiver` 与 `set_prop_desc` 实现真实可观察回调、`this = receiver` 绑定、独立写入及抛错传播。
  - `RefIdMap` 与 `IntIdSet` 仅保留纯 `List` 字段就地修改（不存标量容量/计数），保证递归 `clone_with_refs` / `compare_vals` 调用共享同一底层哈希表。
- 2026-12-14，stage: review (T-06)：独立复审提交 `a8bee9855d9a6f61a1457a626b0ffd921ecf7b92`（[复审报告](../../reviews/016-dsh-graph-fidelity.md)），`outcome: pass`，`blocking_findings: 0`；`check-source`/`compare` `003/004/008/009/010` 全部 `PASS`、`unittest` `016/011/009` `14/14 OK`、`$env:TEMP` 独立双端对照 `ADHOC_MATCH=True`。
- 2026-12-14，stage: merge (T-07)：发布[交付报告](../../reports/016-dsh-graph-fidelity.md)，更新路线回标与归档，经 `wt-guard` + `rebase main` + `wt-guard` + `--ff-only` 合入主分支并完成落地复验。

## 10. 待澄清事项

访问器或 URL 解析涉及 Auto 能力决策时先保留具体失败输入和接口需求。暂不完备的 URL 子集不得标为全量兼容。T-01 负责人以真实调用结果和失败诊断决定放行范围，影响契约时先修订计划。
