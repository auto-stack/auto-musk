---
plan_id: PLAN-014
status: completed
feature_name: 时间精度、无效日期和区域环境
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

# PLAN-014 · 时间精度、无效日期和区域环境

## 0. 变更摘要

R2-A 补差，前置为 PLAN-013 已复审并落地。恢复 JS Number、无效日期与真实 locale 的可观察结果，消除测试侧截断。

## 1. 目标

- 时长保留小数与正确舍入。
- 无效日期、真实区域和显式偏移可区分。
- 日志调用与错误变体得到验证。

## 2. 架构方案

vendor/cosmokit/src/time.at、index.at。保留既有对外调用入口。先复现原偏差，再检查修复与故意退化的行为。

## 3. 技术栈

Windows x64、Auto 原生 A2R、Python 3.11+ 和固定 RC 的 Node/TypeScript。源码和业务控制流使用 Auto，测试工具负责装配与观测。通用能力先验证语言及标准库，按设计 §4 记录最小复现与上游消费提交。窄 Rust/FFI 例外须登记边界、成本和退出条件。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md#r2-next) · [005～010 复核](../reviews/r2-a-port-audit.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/time.ts)

- 规划基线 auto-musk `6da9c46`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/cosmokit/src/time.ts`，blob `6f9065493e56e8a5592704858a51a5d25f605a88`。
- time.at:216 读取无效日期的 ms=0，:729 将小于一秒的值转 i64，:763 遇无效日期返回原模板。cosmokit-time.ts 的截断和 time.spec.at 的固定环境标志无法发现这些差异。
- 执行前核实前置的实际接口与提交。修改限本仓所列实现、直接消费者、验证和文档。共用文件按路线串行，外部依赖仓另按各仓规则立项。

## 5. 详细设计

1. 毫秒路径和 toDigits 保留原数字的文本语义。parseTime 用未截断的结果比较，区分 JS 日期构造发生的 TimeClip 与纯时长计算。保持正负阈值和 Math.round 的非对称舍入。

2. getDateNumber 对无效日期保留 NaN。模板按 RC 对每个日期分量求值并依序只替换一次。先检索整数消费者，保留已验证的合法调用或更新对应调用点，禁止用 0 表示缺失。

3. 读取实际时钟、时区和 locale 并分端记录。固定时间测试用进程隔离，不改系统设置。覆盖 ISO、年值、无效输入、夏令时切换和区域日期，明确记录尚未支持的宿主解析形式。

### 文件与接口

复用原编号 007 对应的 `upstream/maps/vendor/cosmokit/src/`、`tools/dsh/probes/` 与 `vendor/cosmokit/tests/`；修改原验证条目并记录补差计划号。复用现有锁和产品入口。新增 `tests/test_dsh_014_time_precision.py` 负责正反验收。复用已有驱动的命令、隔离 RC 和 Auto 构建，记录实际消费的依赖文件、符号、来源测试及哈希。共享文件按分支登记，禁止用同一文件重复计数。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：把本轮识别的“保留小数与无效日期，去掉环境常量”从待补证据更新为实测范围，保留原交付记录（AC-01～03）。合入另回标路线对应行，保留未闭合差异及其责任计划。

## 6. 测试设计

以下验收待实施。T-02 先形成独立期望与失败样本，T-03～04 接通后在工作树根执行。测试副本与依赖安装在工作树外，不在树内创建链接。

```powershell
python -B tools/dsh/verify.py check-source 007 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 007 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_014_time_precision.py
```

- V-01 原生对照 format(1.5) 为 1.5ms、format(-0.125) 为 -0.125ms，parseTime('0.0005s') 为 0.5。直接比较两端的原始结果，禁止先用 Math.trunc 或整型转换消掉差异。加测 -1500 及四个单位阈值。
- V-02 模板 yyyy-MM 和 Invalid Date 得 NaN-NaN；同一日期 getDateNumber(...,0) 为 NaN。与 Date(0) 的 0 区分，检查无效值在调用者间传递和重复占位符。
- V-03 固定时刻在 UTC 和 Asia/Shanghai 分进程对照，验证默认偏移、显式 0、偏移 setter 与真实本地日历。加测 parseDate('2024')、闰日和有时区偏移的字符串。未实跑的 locale 明示。
- V-04 用日志消费者验秒以下精度。恢复旧截断、无效值回落 0、伪造本地时区，分别检查误差被捕获。

- V-05 回归 007、010。把每个三位编号分别代入上面的 check-source 和 compare，逐次核对退出码并运行该编号的测试。核对完整案名、步骤、原始双端记录、编译正反例、A2R 派发与旧路径零派发。缺入口、零断言、必测跳过或负控未触发不得签收。新探针、上游原测和单端指标分列。

## 7. 验收标准

- AC-01 时长保留小数与正确舍入（V-01）。
- AC-02 无效日期、真实区域和显式偏移可区分（V-02、V-03）。
- AC-03 日志调用与错误变体得到验证（V-03、V-04）。
- AC-04 独立复审重放 V-01～05，核对算法和消费者。合入负责人核实落地身份、报告与 SD-01。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-014/auto-musk`，分支 `plan-014-dev`。Flash 指 DeepSeek Flash。按任务号登记，交接须附冻结输入、预期输出和允许改动的文件。未定型分支返回 T-01。

- [x] T-01 核心负责人，前置 PLAN-013 已复审并落地。定型日期错误通道、数值表示与时钟注入，列出调用者迁移边界。在 §9 登记最小探针、接口和阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 Flash，前置 T-01。仅改测试和探针，去掉探针截断与常量，补齐时长、日期模板和时区矩阵，保存 V-01～04 的实际 RC 输出和失败对照（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。修复格式化、日期有效性和跨模块消费，补真实区域环境采集。留给 T-04 的分支先提供输入与接口，T-04 后复核集成结果（owner_stage: work，V-01～04，AC-01～03）。
- [x] T-04 Flash，前置 T-03。在 §2、§5 范围内按交接清单操作，按 T-03 日期结果类型补模板替换分支，补映射和断言，运行 §6 命令，列出首差异及归属。不得改期望迁就实现（owner_stage: work，AC-01～03）。
- [x] T-05 核心负责人，前置 T-04。核查未覆盖分支和负控，完成 V-05、SD-01，固定待审提交（owner_stage: work，AC-04）。
- [x] T-06 独立复审，前置 T-05。独立将无效日期与纪元混合，核查测试驱动未清洗差异。独立报告绑定提交与计划修订（owner_stage: review，AC-01～04）。
- [x] T-07 合入负责人，前置 T-06 通过。按 AGENTS.md 双次 guard、变基、快进合入及落地复验，发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-14，stage: new，PLAN-014 r1，outcome: pass，next: 确认 013 落地后进入 work T-01。当前为草案，实施与独立复审待执行。
- 2026-12-14，stage: work (T-01～T-05)，PLAN-014 r2：
  - **亚秒与 `parse_time` 精度**：`time.at` 内建无依赖 ES262 `js_number_to_string(x f64)` 并在 `< 1000ms` 路径替代 `.to(i64)` 截断（`format(1.5d)=="1.5ms"`、`format(-0.125d)=="-0.125ms"`、`-0.0d->"0ms"`），补充 `format_nan` / `format_pos_inf` / `format_neg_inf`；`cosmokit-time.ts` 移除 `Math.trunc(Time.parseTime(s))`，`time.spec.at` 改为 `List<f64>` + `json_f64_arr` 原样序列化 `0.0005s -> 0.5` 与 `0.000125s -> 0.125`，并与 `parseDate('0.0005s')` `TimeClip`（`±8.64e15`）区分。
  - **无效日期传播**：引入 `DateNumber`（`valid bool`、`value int`、`to_js_str()`），`get_date_number` 对无效日期返回 `DateNumber.nan()`（不再回落 `0`）；`template` 对 `!time.valid` 按 `yyyy->NaN`、`yy->N`、`MM/dd/hh/mm/ss->to_digits_str("NaN",2)`、`SSS->to_digits_str("NaN",3)` 求值（`yyyy-MM` 得 `"NaN-NaN"`）；迁移 `time.spec.at` 与 `test_dsh_011_verify_contract.py` 并闭合前 3 项审计反例。
  - **真实 `TZ`/locale 与环境契约**：通过纯 Auto `env_get_w16` 读取 `TZ` 与 `LC_ALL`/`LC_TIME`/`LANG`，`wall_tz_offset_min_at` 实测覆盖 `UTC`/`GMT`、`Asia/Shanghai`/`Tokyo`/`Kolkata` 与 `America/New_York`（2007+ 夏令时），无设置时回退 `sys_info_i32(2)`；去掉 `"locale_tag_present":true` 常量并分别打印真实 `TS_ENV|` / `AUTO_ENV|`；`try_parse_iso_datetime` 补全 `YYYY` 与 `YYYY-MM`。未支持的任意 IANA 时区库与英文自然语言日期保留为 `time.toml` `[gaps]`。
- 2026-12-14，stage: review (T-06)，PLAN-014 r2，commit `faae5d6abdbc03ad2f66487ab0cc9cc93aee3b7b`，`outcome: pass`，`blocking_findings: 0`（含 4 项非阻塞提示），详见 [复审报告](../reviews/014-dsh-time-precision.md)。
- 2026-12-14，stage: merge (T-07)，完成交付报告 [014-dsh-time-precision.md](../reports/014-dsh-time-precision.md)、回标路线并归档。

## 10. 待澄清事项

涉及日历解析或操作系统时钟的通用缺口先交给标准库。环境不可用时给出可复跑命令，禁止伪造区域标志。T-01 负责人以真实调用结果和失败诊断决定放行范围，影响契约时先修订计划。
