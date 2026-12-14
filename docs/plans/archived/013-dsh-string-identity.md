---
plan_id: PLAN-013
status: completed
feature_name: 字符串别名、类型与数字属性键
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

# PLAN-013 · 字符串别名、类型与数字属性键

## 0. 变更摘要

R2-A 补差，前置为 PLAN-012 已复审并落地。修正函数身份的观测方式，补齐数值键域与 UTF-16 边界，核实上游同名类型和值的导出。

## 1. 目标

- 别名身份由真实绑定证明，阻塞时不得签收。
- 数字键与 UTF-16 路径对照正确。
- 类型和调用者证据可复查。

## 2. 架构方案

vendor/cosmokit/src/string.at、index.at。保留既有对外调用入口。先复现原偏差，再检查修复与故意退化的行为。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/string.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/cosmokit/src/string.ts`，blob `6f7084488196e9d73075dfcdb72cd5998ba6dfe6`。
- string.spec.at:156 取若干输出相等填入 alias_identity；TS 探针直接比较函数引用。string.at 的 PropertyKey.num_val 是 int，camelize 和 hyphenate 是转发函数。string.toml 已登记字面量类型与孤立代理项限制。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. 把 identity 与 behavior 分字段检查。先试 Auto 真正的导入别名或可验证的同一可调用绑定，比较两个独立消费模块拿到的对象。若语言只有静态函数，保留未支持状态、实际编译诊断与上游需求，禁止用返回值相同代填 identity。

2. 保留现有整数调用入口，补充 number 属性键的 JS 转字符串规则。覆盖小数、负零、非有限值、大指数、symbol 与字符串键，不能将所有键先转成字符串再决定点号。

3. 用 UTF-16 单元数组对照代理对和孤立代理项；有效文本走产品字符串路径。TS 的 camelize<S>、hyphenate<S> 与值别名分别编译。列出 Auto 可表达约束及真实 logger 消费调用，记录不可表达的编译期结果。

### 文件与接口

复用原编号 006 对应的 `upstream/maps/vendor/cosmokit/src/`、`tools/dsh/probes/` 与 `vendor/cosmokit/tests/`；修改原验证条目并记录补差计划号。复用现有锁和产品入口。新增 `tests/test_dsh_013_string_identity.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：把本轮识别的“区分别名身份、值等价和类型约束”从待补证据更新为实测范围，保留原交付记录（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 006 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 006 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_013_string_identity.py
```

- V-01 TS 断言 camelize===camelCase、hyphenate===paramCase。换成同输出包装函数必须能使身份验证失败。Auto 端也须测真实可观察身份，缺能力时记录待验，回到 T-01。
- V-02 formatProperty(1.5) 为 [1.5]，数字 -0 为 [0]，字符串 '1.5' 保留 JSON 引号。加入 NaN、Infinity、指数边界、符号及带引号键，按字节对照。
- V-03 类型 camelize<'x_y'> 保持 x_y，运行时为 xY；类型 hyphenate<'AB'> 为 -a-b，运行时为 ab。验证首字符扩张、代理对、孤立高低代理项及连续分隔符。
- V-04 通过 index 消费 hyphenate，检查日志键名。将数值通道改回整数、去掉类型映射或只比较结果，至少一个对应负例失败。

- V-05 回归 006、010。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 别名身份由真实绑定证明，阻塞时不得签收（V-01）。
- AC-02 数字键与 UTF-16 路径对照正确（V-02、V-03）。
- AC-03 类型和调用者证据可复查（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-013/auto-musk`，分支 `plan-013-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 PLAN-012 已复审并落地。确定函数身份、类型约束和 number 的可表达形式，冻结未支持项的判定。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，补齐数字键与代理项夹具，记录属性后缀预期，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。接通真实别名、跨模块类型与数字格式，修正 string.spec.at、TS 探针和映射。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，按 T-03 数值 API 补 format_property 数字键分支，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。用返回值完全相同的不同函数验证身份测试的区分能力。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-013 r1，outcome: pass，next: 确认 012 落地后进入 work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-14，stage: work (T-01～T-05)，PLAN-013 r2：
  - **别名身份边界**：Auto 静态函数不支持一等函数值比较（`source.module-symbol` / PLAN-964）、闭包无 `==`（`Verify/verify.type-mismatch`）、模块禁止自导入（`source.module-path`）。因此 `index.at` 改为真实符号别名重导出 `pub use string.camel_case as camelize` / `pub use string.param_case as hyphenate`（`generated.rs` 中独立消费者均直调单一 `fn_..._string_camel_case` / `fn_..._string_param_case`，经 `verify.py` 扩展支持 `as` 别名并拒绝 `pub use string.camelize` 包装替身）；TS 探针移除 `TRACE|alias_identity` 伪替换，改由 `alias_behavior` 承载值对照并单独以 `assert.strictEqual(camelize, camelCase)`/`assert.strictEqual(hyphenate, paramCase)`（输出 `TS_ALIAS_IDENTITY|...`）拦截同输出包装函数。`string.at` 同名转发函数保留并注明语言边界供直接 `use string.*` 调用。
  - **数值属性键**：`PropertyKey` 扩充 `num_f64`、`num_kind`（`NUM_KIND_INT`/`F64`/`NAN`/`POS_INF`/`NEG_INF`/`NEG_ZERO`）及 `prop_num_f64`/`prop_neg_zero`/`prop_nan`/`prop_pos_inf`/`prop_neg_inf`/`js_number_to_string`，严格按 ES262 §6.1.6.1.20 格式化 `-0`、`NaN`、`±Infinity`、`e+21`/`e-7` 指数边界并保持 string 与 number 区分（`["1.5"]` vs `[1.5]`、`.NaN` vs `[NaN]`）。
  - **UTF-16 与类型约束**：补齐 `camel_case_utf16`、`param_case_utf16`、`snake_case_utf16` 与 `ffi` 首字符扩张、`0xD800`/`0xDC00` 孤立代理项数组实测；TS 类型与运行分歧（`camelize<'x_y'>=='x_y'` vs `'xY'`、`hyphenate<'AB'>=='-a-b'` vs `'ab'`）及 `formatProperty(null/undefined/{})` 编译期拒绝由 `cosmokit-string-types.ts` 验真；Auto 实参类型误传由编译期报错验证。
- 2026-12-14，stage: review (T-06)，PLAN-013 r2，commit `4d52e69a01edee396a124fed423314551f4f3671`，`outcome: pass`，`blocking_findings: 0`（含 2 项非阻塞提示），详见 [复审报告](../reviews/013-dsh-string-identity.md)。
- 2026-12-14，stage: merge (T-07)，完成交付报告 [013-dsh-string-identity.md](../reports/013-dsh-string-identity.md)、回标路线并归档。

## 10. 待澄清事项

类型或同一绑定缺口按设计 §4 交给语言负责人。未闭合的分支保持未验，禁止把仅 tsc 成功算成 Auto 通过。T-01 负责人以真实调用结果和失败诊断决定放行范围，影响契约时先修订计划。
