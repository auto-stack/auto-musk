---
plan_id: PLAN-012
status: archived
feature_name: 集合复杂度与稀疏快照
author: [Codex]
created_at: 2026-12-14
updated_at: 2026-12-14
plan_revision: 1
current_step: 0
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-012 · 集合复杂度与稀疏快照

## 0. 变更摘要

R2-A 补差，前置为 PLAN-011 已复审并落地。修正全异输入的二次扫描，并让不可变快照保留数组空洞和长度。

## 1. 目标

- 集合操作保持次序且无二次重扫。
- 稀疏快照与已占用 undefined 可区分。
- 共享消费者与退化变体可复验。

## 2. 架构方案

vendor/cosmokit/src/array.at、misc.at、volatile.at。保留既有对外调用入口。先复现原偏差，再检查修复与故意退化的行为。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/array.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/cosmokit/src/array.ts`，blob `18ed5e407fe6932b2ca9eb2267d63deffca3a8cf`。
- array.at:44 的 set_push_unique 对已经生成的结果调用 arr_includes_svz。volatile.at:150 对每个位置 arr_push，引入了原来不存在的属性。对应上游 volatile.ts 的 snapshot 使用 Array.map，blob a64c35f253e1619c20b8f95ee32fab0e1eb2684b。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. 保持 contain/intersection/difference 的 every/filter/includes 路径。仅对 array_union、deduplicate 引入按 SameValueZero 判等的成员索引和有序输出。复用现有集合或标准库哈希能力，禁止按调试字符串判断对象或线性重扫结果。

2. 为 NaN、±0、布尔、字符串、对象、符号和 undefined 明确等价键。先对负零规范化，首次出现写入，已存在不写。对象按身份，处理冲突。输出顺序独立于哈希桶顺序。

3. snapshot_inner 先建相同长度的稀疏数组，仅对存在的槽递归写值，最后冻结。引用保留、祖先环拒绝和 004 的多路径枚举照原样对照。显式 undefined 仍是已占用槽。

### 文件与接口

复用原编号 004、005 对应的 `upstream/maps/vendor/cosmokit/src/`、`tools/dsh/probes/` 与 `vendor/cosmokit/tests/`；修改原验证条目并记录补差计划号。复用现有锁和产品入口。新增 `tests/test_dsh_012_set_sparse.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：把本轮识别的“保序集合与快照空槽都对齐”从待补证据更新为实测范围，保留原交付记录（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 005 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 005 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_012_set_sparse.py
```

- V-01 对全异 256、512、1024、2048 元素和高重复序列记录实际成员查询和相等比较数。原实现全异为 n(n−1)/2。要求一项一次成员判定、无逐次遍历输出，固定分布下翻倍比较量不得呈稳定四倍增长。计数包含底层候选键比较。
- V-02 输入 [NaN,NaN,-0,0,false,1,'1',obj,obj,同形新对象]，对照去重、联合、顺序、身份和正零。独立强制碰撞与不同顺序，检查集合和普通 includes 语义。
- V-03 实际调用 createVolatile([,1])，输出长度 2、键仅 '1'、首槽不存在。对照 [undefined,1]、两端空洞、全空洞、冻结拒写、嵌套对象和自环。检查原件仍可修改。
- V-04 重放 004、005、009、010。变体恢复全表扫描、快照逐项 push、将同形对象视为同一引用，分别要求成本与语义断言失败。

- V-05 回归 004、005、009、010。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 集合操作保持次序且无二次重扫（V-01）。
- AC-02 稀疏快照与已占用 undefined 可区分（V-02、V-03）。
- AC-03 共享消费者与退化变体可复验（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-012/auto-musk`，分支 `plan-012-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 PLAN-011 已复审并落地。核准 Auto 集合与哈希键、碰撞观测和稀疏槽 API。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，按固定向量移植稀疏用例并检查快照的索引存在性，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现成员索引并验证复杂度和对象生命周期，保持普通 filter 行为。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，按 T-03 的槽位接口完成 snapshot_inner 数组分支，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。用跨实例符号、碰撞和连续空洞复验，检查真实比较计数。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-012 r1，outcome: pass，next: 确认 011 落地后进入 work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-14，stage: work（T-01～T-05）：
  - 纯 Auto 实现：[`misc.at`](../../vendor/cosmokit/src/misc.at) `own_enumerable_string_keys()` 增加 `JS_ARRAY`/`JS_FROZEN_ARRAY` 占槽索引枚举；[`volatile.at`](../../vendor/cosmokit/src/volatile.at) `snapshot_inner` 与 `volatile_visit` 分别保留稀疏空洞/长度并跳过空洞；[`array.at`](../../vendor/cosmokit/src/array.at) 新增溢出安全 2 的幂分离链接 `SvzSet`（`mut fn add`/`rehash`，`HASH_MOD=33554393`）与统计/强制碰撞辅助（`svz_set_reset_stats`、`svz_set_lookups`、`svz_set_comparisons`、`svz_set_set_hash_mask`），保持 `contain`/`intersection`/`difference`/`remove`/`make_array` 原语义。
  - 更新 `004`/`005` 探针/规格/映射与 `tests/test_dsh_011_verify_contract.py`（第 7 项反例 `volatile_sparse_hole` 转为双向 `False` 相等断言），新增 [`tests/test_dsh_012_set_sparse.py`](../../tests/test_dsh_012_set_sparse.py) 覆盖 `V-01`–`V-04`。
  - 实测：`deduplicate(256/512/1024/2048)` 全异序列实测 `(lookups, comparisons)` 分别为 `(256, 132)`、`(512, 242)`、`(1024, 572)`、`(2048, 1118)`（相对二次基线 `32640` / `2096128` 呈近似线性，`c2048/c1024 = 1.95x`）；`check-source` 与 `compare` `004`/`005`/`009`/`010` 全部 `PASS`（`first_diff=null`）；受影响单测 `test_dsh_004/005/009/010/011/012` `Ran 34 tests in 1508.508s — OK`。已同步 `SD-01`（`docs/designs/014-native-harness.md`）。待进入 `T-06` 独立复审。
- 2026-12-14，stage: review（T-06），reviewed_commit: `458663f7b0a28d3a47ec73fac10b1fedfb7ad808`，outcome: pass，blocking_findings: 0（[复审报告](../reviews/012-dsh-set-sparse.md)）。独立复验 `256..2048` 线性比较计数（`(2048, 526)`）、int32 极值不溢出、跨实例全局/唯一 Symbol 与 `svz_set_set_hash_mask(0)` 强制碰撞、`[, ,1, ,2, ,]` 连续空洞、`test_dsh_012`+`test_dsh_011`（8/8 OK）及 `check-source`/`compare` `004/005/009/010` 全部通过。
- 2026-12-14，stage: merge（T-07），已写入[交付报告](../reports/012-dsh-set-sparse.md)、更新[移植路线](../roadmaps/native-harness.md)标记 PLAN-012 完成并开启 PLAN-013、归档本计划并经 `wt-guard` + `rebase main` + `--ff-only` 合入主干。

## 10. 待澄清事项

若当前标准库集合无法提供相等键或身份哈希，先在 Auto 侧提交最小复现。以机制和比较数为证，墙钟时间单列。T-01 负责人以真实调用结果和失败诊断决定放行范围，影响契约时先修订计划。
