---
plan_id: PLAN-011
status: archived
feature_name: 差分验证器与来源检查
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

# PLAN-011 · 差分验证器与来源检查

## 0. 变更摘要

R2-A 补差，前置为 010 已交付并已有本轮复核记录。让真实运行、轨迹和来源的任一不一致都能导致失败。为同文件分段移植和跨包导入提供现有驱动的增量支持。

## 1. 目标

- 轨迹完整性与 JSON 类型均被检查。
- 每条映射可追溯且跨包扩展不破坏旧清单。
- 真实入口能复验并保留已知行为差异。

## 2. 架构方案

tools/dsh/verify.py。保留既有对外调用入口。先复现原偏差，再检查修复与故意退化的行为。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/index.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/cosmokit/src/index.ts`，blob `b6b7144168ae62cf1242fe051baa4ba35babcaa7`。
- parse_trace_output 当前只校验数量，first_trace_diff 用 Python 值相等。verify_barrel_reexports.load_child 仅在模块首次出现时校验来源。check_source 对非相对依赖直接跳过。tests/test_dsh_010_cosmokit_index.py:159 固定十个编号，且假定 ≥003 都是 CosmoKit。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. 以现有 maps 的 tests 和审核过的逐案步骤清单为基准。TRACE 至少有 case、step 和该场景要求的载荷，按既有轨迹冻结各案步序及标识。每案唯一 CASE_PASS，末尾唯一 ALL_SPEC_PASS。拒绝缺步、重复标记、空载荷、同名缺案、重复 JSON 键及非标准 NaN。保留已知的 A2R 退出行和独立计量行。

2. first_trace_diff 递归区分 null、boolean、number、string、数组和对象。数值比较按 JS Number，保留既有负零、空洞等专用标签。首差异须定位 case、步骤、字段路径与两端值。必须断言 TS 和 Auto 的用例集合、顺序和轨迹，不能只让两端相互印证。

3. 逐条核对 source_plan、source_module、source_blob、原始符号及 Auto 绑定。可缓存源文本，不能省略同模块后续条目的检查。识别 workspace 包名到入口文件的依赖，type-only 与运行边分开。允许同一源按不同 plan 显式分段。按路径核对 CosmoKit 七文件，保留 001～010 必备子集和 397/9 清单。修复计划沿用原编号验证入口，新增源片从 018 注册，工具计划无需虚构 TS 源。

4. 清点 001～010 探针中常量、同值替代身份和手写清单。把只属于一种运行时的观测移入独立断言，保留已知差异到对应计划。保留既有回归，不删减断言。把复核新增的七个反例作为独立测试，修复前逐个核对差异的位置与值，修复后逐项转为相等断言。反例复现只证明工具捕获了差异，不能计入产品兼容通过数。

### 文件与接口

复用 tools/dsh/probes/ 和原编号的测试。001、002 的映射在 upstream/maps/packages/util/{deque,error}/src/，测试在 packages/util/{deque,error}/tests/。003～010 的映射与测试分别在 upstream/maps/vendor/cosmokit/src/ 和 vendor/cosmokit/tests/。011 是工具修复，以下 010 仅作正常入口示例。新增 `tests/test_dsh_011_verify_contract.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：把本轮识别的“拦截假通过，允许下一包注册”从待补证据更新为实测范围，保留原交付记录（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_011_verify_contract.py
```

- V-01 输入 TRACE|{}、两次 CASE_PASS|a、ALL_SPEC_PASS|2，必须非零。分别试两端同时少同一步、错误案名、重复步骤、额外终态、空轨迹。正常多步与既有 010 计量行通过。
- V-02 嵌套对象的 true 对 1、false 对 0、null 对缺失、对象对字符串都必须定位首差异。合法 1 和 1.0 作为同一数值处理。用含特殊键的 JSON 测重复键拒绝。
- V-03 只篡改同一 types 模块第二条记录的来源计划、blob 或绑定。再试登记虚拟测试包导入 CosmoKit、删依赖、错入口、合法 type-only。真实清单不写测试包。验证 008、009 仍只计一个源。
- V-04 从 check-source 和 compare 两个公开入口运行 001～010，并跑 unittest 全量。让一个子进程故意返回非零以确认外层不会误报。若原探针暴露语义差异，保留原输出与复现，将兼容结论交给 012～017。

- V-05 回归 001～010。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。另运行 `python -B -m unittest discover -s tests -p "test_dsh_*.py"`。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 轨迹完整性与 JSON 类型均被检查（V-01、V-02）。
- AC-02 每条映射可追溯且跨包扩展不破坏旧清单（V-03）。
- AC-03 真实入口能复验并保留已知行为差异（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-011/auto-musk`，分支 `plan-011-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 010 已交付并已有本轮复核记录。定型逐案轨迹契约，检查现有 10 组合法输出和公共接口。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，使用复核报告附录复现七个反例，给解析、比较和同模块第二条来源写失败输入，整理每案名称和步骤，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。改 parse_trace_output、first_trace_diff、load_child、check_source 与 010 清单断言，核验跨包注册。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，仅补已冻结的轨迹字段声明与诊断路径测试，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。让双端同时漏步、同模块首条正确后条造假，验证外层失败。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-011 r1，outcome: pass，next: work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-14，stage: work（T-01～T-05）：
  - T-01 逐案步序清点与合同选择：`002`～`010` 的 `TRACE|` 案名与 `CASE_PASS|` 一一对应；`001`（`deque.spec.at` 与 `TS_DEQUE_DRIVER`）在第 5 组额外发出 `t02_equal_content_trace`（steps 1..5）并由 `test_dsh_001_deque.py` 锁定 `len(auto_cases)==8`。采取不改历史 `001` 测试与规格的边界方案：在 `PlanSpec` 增设 `expected_aux_trace_cases=("t02_equal_content_trace",)`，仅对显式声明的子轨迹放行无独立 `CASE_PASS|`，同时仍对其 `expected_case_steps` 严格核对；对 `002`～`010` 及任何未声明子轨迹一律拒绝缺 `CASE_PASS|`。
  - T-02～T-05 实施：强化 `tools/dsh/verify.py`（`_strict_json_loads`、`parse_trace_output`、类型严格递归 `first_trace_diff`、`verify_barrel_reexports` 逐条校验子模块 blob 与子映射 `source_plan`、`scan_ts_imports` `import { type ... }` 与多行导入解析、`check_source` 读取 `tsconfig.base.json` 工作区包入口解析与 `unique_source_count` 去重），将 `tests/test_dsh_010_cosmokit_index.py` 改为子集与 `vendor/cosmokit/src/` 路径计数断言，并新增 `tests/test_dsh_011_verify_contract.py`（覆盖 `V-01`～`V-04` 及附录 7 项诊断反例）。
  - 实测：`check-source 001`～`010` 与 `compare 001`～`010` 全部通过（`first_diff=null`）；`python -B -m unittest -v tests/test_dsh_011_verify_contract.py` 4/4 OK；`python -B -m unittest discover -s tests -p "test_dsh_*.py" -v` `Ran 76 tests in 4876.891s — OK`。已同步 `SD-01`（`docs/designs/014-native-harness.md`）。待进入 `T-06` 独立复审。
- 2026-12-14，stage: review（T-06），reviewed_commit: `58eaea992984a3bd88255fb187dc5064f7b854bb`，outcome: pass，blocking_findings: 0（[复审报告](../reviews/011-dsh-verify-contract.md)；2 项 S4 非阻塞注记）。独立对抗验证双端同漏 `case_1` step 11 时 `compare 003` 退出码 1（`step sequence mismatch`），`check-source`/`compare 010`、`compare 001/003/009` 与 `test_dsh_011`+`test_dsh_010`（9/9 OK）全通过。
- 2026-12-14，stage: merge（T-07），已写入[交付报告](../reports/011-dsh-verify-contract.md)、更新[移植路线](../roadmaps/native-harness.md)标记 PLAN-011 完成并开启 PLAN-012、归档本计划并经 `wt-guard` + `rebase main` + `--ff-only` 合入主干。

## 10. 待澄清事项与 001～010 探针常量/占位清点

1. **历史探针中的常量与同值替代（已清点并路由至后续修复计划，本计划仅捕获不粉饰）**：
   - `vendor/cosmokit/tests/misc.spec.at:277`（`"alias_same":true` 手写 `valueMap === mapValues` 结果）→ 路由 `PLAN-013`（函数身份与别名机制）。
   - `vendor/cosmokit/tests/string.spec.at:156`（`camelize == camel_case` 以返回值代替函数引用身份）→ 路由 `PLAN-013`。
   - `tools/dsh/probes/cosmokit-time.ts:137`（`Math.trunc(Time.parseTime(s))` 截断小数）与 `vendor/cosmokit/tests/time.spec.at:231`（`"locale_tag_present":true`）→ 路由 `PLAN-014`。
   - `vendor/cosmokit/tests/clone-equality.spec.at:81`（`getter_calls = 0` 未接到真实可调用访问器）→ 路由 `PLAN-016`。
   - `tools/dsh/probes/cosmokit-index.ts:217-218`（`flat_live: true, slots_reused: true` TS 侧常量）→ 路由 `PLAN-017`。
2. **审计 7 项双端差异诊断反例去向**：均已在 `tests/test_dsh_011_verify_contract.py::test_v04_subprocess_nonzero_and_seven_audit_counterexamples` 通过 `node --experimental-transform-types` 与 `auto.exe` (`engine="a2r"`) + `verify.first_trace_diff` 实证捕获（只证验证器可检出，不计产品兼容）：前 3 项（`Time.format(1.5)`、`Time.template(NaN)`、`Time.getDateNumber(NaN)`）交 `PLAN-014`，中间 2 项（`fromBase64('-_8=')`、`fromHex` 无 Buffer）交 `PLAN-015`，`URL` IPv6 交 `PLAN-016`，`createVolatile([,1])` 稀疏空槽交 `PLAN-012`。
