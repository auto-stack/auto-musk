---
plan_id: PLAN-021
status: archived
feature_name: 元数据、引用图重建与延迟解析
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

# PLAN-021 · 元数据、引用图重建与延迟解析

## 0. 变更摘要

R2-B，前置为 PLAN-020 已复审并落地。保留 Schema 的引用图、序列化、延迟构建、显示元数据和 simplify，在配置往返后仍可使用原调用入口。

## 1. 目标

- 共享引用与跨端往返正确。
- 元数据与递归解析保持原有次序。
- 简化和图变体可区分。

## 2. 架构方案

vendor/schemastery/src/index.ts 的 259～278、311～323、334～384、401～414、422～479、576～587、640～647 与格式化、元数据剩余分支。通过 CosmoKit 包级 API 取值，TS 与 Auto 消费相同输入图，比较返回值、输入变化、引用和异常路径。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/schemastery/src/index.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/schemastery/src/index.ts`，blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`。
- toJSON 用外层 uid 与 refs 表，构造器先还原节点再连边。lazy 的解析和序列化分别触发首次构建。i18n、badges 与一般链式元数据并非完全相同的复制方式。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. 逐项迁移 mergeDesc、getInner、extractKeys、i18n、deprecated、experimental、description、comment、link、role、extra 和剩余布尔开关。观察 meta、badges、dict/list/inner/sKey 是否共享。不要把所有 setter 都机械改成深拷贝。

2. toJSON 按 uid 建表，嵌套节点仅写引用。构造器按两遍恢复 sKey、inner、list、dict，保留共享与回边。覆盖回调和构造器的 toJSON 形式、字符串回调还原成功和失败两支。用固定受控源码样例验证；若 Auto 不能保持相同行为，登记具体语言或运行时缺口，禁止静默跳过。

3. 延迟节点在实际消费或首次序列化时才调用 builder，合并元数据，缓存 inner。检查递归树只展开已给数据。新增 volatile 路径由 022 处理。simplify 要按 object/dict、array/tuple、intersect/union 分别保留默认比较、键过滤及回落行为。

4. 跨端使用真实 UID 所形成的整图，比较时仅允许 ID 双射。两次独立序列化和异常后再次调用都必须对照 RC，记录异常对后续状态的真实影响。

### 文件与接口

以 `vendor/schemastery/src/index.at` 为实现入口，向 018 的同源 index.toml 增加本计划负责的符号和分支。在 `upstream/dsh.lock` 和 `tools/dsh/verify.py` 的 PLAN_SPECS 注册 021，新增 `tools/dsh/probes/schema-roundtrip.ts`、配套类型探针和 `vendor/schemastery/tests/schema-roundtrip.spec.at`。新增 `tests/test_dsh_021_schema_roundtrip.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：将“同一配置图可跨端往返与简化”从待移植更新为已覆盖的源码段、分支和用例（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 021 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 021 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_021_schema_roundtrip.py
```

- V-01 同一子节点在两个键下使用，记录 refs 数与两个引用相同。TS 写 → Auto 读并验证 → TS 再读，反向也跑。含未提供 meta 的节点及嵌套 list、sKey。按键路径核实重建身份。
- V-02 给两个 locale 传 $description、$desc、$inner、$value、$key 与普通子项，验证回落、键过滤、徽章次序和旧节点的元数据变化。对含 callback 的配置核对序列化和还原后的实际调用。
- V-03 分别给定根节点和含一级子节点的树，缺失 children 得空列表；检查 builder 实际次数及重复访问。对 object、dict 默认值、union 首个成功、tuple、多项交集比较简化结果，补齐元数据未给的输入。
- V-04 用错误的单遍引用还原、重复创建共享节点、提前递归求值、简化时错误合并 dict 的变体检查区分力。记录触发过的所有映射分支。

- V-05 回归 009、018、019、020、021。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 共享引用与跨端往返正确（V-01）。
- AC-02 元数据与递归解析保持原有次序（V-02、V-03）。
- AC-03 简化和图变体可区分（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-021/auto-musk`，分支 `plan-021-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 PLAN-020 已复审并落地。确定 uid 图、延迟调用和回调还原支持边界，冻结往返样本。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，编制双语言 JSON 样本、路径关系和 locale 对照表，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现两遍重建、lazy、i18n、simplify 与回调和构造器的序列化语义。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，按冻结键表补 role、link、comment 和徽章方法，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。从对端原始 JSON 启动，验证别名、分支和回调执行，拒绝只测本端往返。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-021 r1，outcome: pass，next: 确认 020 落地后进入 work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-15，stage: work (T-01..T-05)，`plan-021-dev`：在纯 Auto `vendor/schemastery/src/index.at` 落地两遍 `refs` 还原、RFC 8259 `js_json_parse`、`to_json`/`schema_to_json_with_lazy`（含递归循环预插与构造器/回调文本序列化）、`schema_lazy`/`FR_LAZY`（延迟构建与外部 `meta` 合并）、`simplify`（`object`/`dict` 差异化默认比较、`array`/`tuple`/`intersect`/`union`）、`i18n`/`merge_desc`/`get_inner`/`extract_keys` 及 `deprecated`/`experimental`/`description`/`comment`/`link_url`（避开 `link` 关键字）/`disabled`/`collapse`/`hidden`；登记 `dynamic_js_function_eval` 明确运行时缺口（AOT 无 `new Function` JIT，缺 `tf_cb` 明确抛错）；通过 `check-source 021`（16 符号）、`compare 021`（4 cases / 9 traces、`type_probe=0`、`engine=="a2r"`、`legacy_dispatches==0`）、`test_dsh_021_schema_roundtrip.py`（4/4 OK，含 TS↔Auto 真实 JSON 往返、4 项 V-04 变异负控与 `[gaps]` 显式负控）及 V-05 回归。
- 2026-12-16，stage: review (T-06)，commit `02acdab` (`plan_revision: 1`)：独立复审通过（[`docs/reviews/021-dsh-schema-roundtrip.md`](../reviews/021-dsh-schema-roundtrip.md)），`outcome: pass`，`blocking_findings: 0`；重放 `check-source`/`compare` `009,018,019,020,021` 与 `test_dsh_021_schema_roundtrip.py`（`4/4 OK`）及 `$env:TEMP` 双向 TS↔Auto 外部消费者实测全通过。
- 2026-12-16，stage: merge (T-07)：发布交付报告 [`docs/reports/021-dsh-schema-roundtrip.md`](../reports/021-dsh-schema-roundtrip.md)，回标 `docs/roadmaps/native-harness.md` 与 `docs/designs/014-native-harness.md`（`SD-01`），归档至 `docs/plans/archived/021-dsh-schema-roundtrip.md`，执行 `wt-guard.ps1`、变基与 `--ff-only` 合入及落地复验。

## 10. 待澄清事项

源回调属于复杂运行时边界。先核查上游真实使用和可支持输入；仅能保存文本时不得宣称可执行往返或提前签收。T-01 负责人以真实调用结果和失败诊断决定放行范围，影响契约时先修订计划。
