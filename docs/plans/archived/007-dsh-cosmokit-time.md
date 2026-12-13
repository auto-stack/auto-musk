---
plan_id: PLAN-007
status: archived
feature_name: CosmoKit · Time 时间解析、偏移与格式化
author: [Codex]
created_at: 2026-12-13
updated_at: 2026-12-13
plan_revision: 1
current_step: 6
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-007 · Time 时间解析、偏移与格式化

## 0. 变更摘要

R2-A · 复刻 Time 的模块状态、日期构造、时间段语法和日志输出，实测 Auto 日期、时钟、数值舍入和标准库缺口。

## 1. 目标

- AC-01 常量、时区状态与日期往返精确一致。
- AC-02 解析、舍入和格式化在可复现时钟下对齐。
- AC-03 真实时间调用、跨模块状态和错误变体均经验证。

## 2. 架构方案

模块加载时偏移 + 时间输入 → 时间段或日期分支 → 时间戳、日编号及日志文本。符号、算法分支和行为均以固定 RC 为准。TS 用于对照，产品逻辑使用 Auto。

## 3. 技术栈

Windows x64 首验，Auto 原生 A2R、Node/TypeScript、Python 3.11+。复用 `tools/dsh/verify.py` 的 PlanSpec、check_source、compare 与 `TRACE|` 轨迹，沿用 `upstream/dsh.lock` 和 `upstream/licenses/cosmokit-LICENSE`。记录实际工具链版本、模块清单和编译产物哈希。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [R2-A 路线](../../roadmaps/native-harness.md#r2-a) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cosmokit/src/time.ts)

- 基线为 auto-musk `1d6b48c`。调度前置为 006 的 TS 变换入口。实施前核对前置提交、实际 Auto API 和验证器变化。
- DSH `dsh-v0.2.2-rc.5`，源文件 `vendor/cosmokit/src/time.ts`，Git blob `6f9065493e56e8a5592704858a51a5d25f605a88`。
- time.ts 无运行时 import。vendor/logger-console/src/shared.ts:79、93 分别调用 Time.template 和 Time.format。模块 timezoneOffset 的初值由加载时的 Date 给出，parseDate 与 template 仍使用本地日历。必须分别控制这两个来源。

用户授权本轮制定计划。后续实施限本仓目标模块、必要的共享值表示、验证入口、测试、锁、映射与文档。按路线串行修改共用文件。通用能力缺口按设计 §4 记录最小源、预期、实测、归属及解除条件，外部仓另行立项。

## 5. 详细设计

1. 对应 Time、millisecond、second、minute、hour、day、week 和 timezoneOffset。按顺序保留 setTimezoneOffset、getTimezoneOffset、getDateNumber、fromDateNumber。显式 0 不得被默认值覆盖。日号为 floor((毫秒/60000−偏移分钟)/1440)，反向先构造日号日期再加偏移。

2. numeric 与 timeRegExp 对应有序、可选、各最多一次的周日时分秒。按原正则允许小数和缩写，整串失败返回 0。parseDate 按非零时长、仅时分秒、月日加时间、原输入与空输入分支，保留 Invalid Date、0s 的回落与日期构造语义。

3. format 按绝对值选择单位，按带符号的 Math.round 舍入。toDigits 以字符串左补零。template 依次对 yyyy、yy、MM、dd、hh、mm、ss、SSS 各替换第一次。显式日期使用本地年月日字段。

4. 测试驱动在隔离进程注入同一固定毫秒时刻，记录时区、locale、Date.now 与 new Date() 的来源。原模块默认加载路径也必须实跑。用 RC 实际解析结果判定区域格式和无效日期；测试不得修改系统时间和时区。

### 落点和证据

- 新增 `vendor/cosmokit/src/time.at`，建立 `upstream/maps/vendor/cosmokit/src/time.toml`。逐项登记公开与私有符号、分支、测试、消费者及剩余缺口。
- 注册 `PLAN_SPECS["007"]` 和锁条目，绑定源、探针、依赖与许可。新增 `tools/dsh/probes/cosmokit-time.ts` 和对应的 `cosmokit-time-types.ts`，分别验证运行时与类型使用。由隔离 RC 真正导入原始模块。
- 新增 `vendor/cosmokit/tests/time.spec.at` 与 `tests/test_dsh_007_cosmokit_time.py`。按实际模块登记 extra_auto_modules，消费者必须调用产品函数。变体在独立临时副本运行。

### 规范增量

SD-01 在 `docs/designs/014-native-harness.md` §2.1 的已移植模块记录中，将 time.ts 从待移植更新为本片实际覆盖范围，写明差异与能力缺口（AC-01～03）。交付时在 R2-A 路线本行链接报告、复审和归档计划，另核对下游前置。

## 6. 测试设计

T-02～03 接通以下新编号。命令均在专用工作树根执行，测试依赖、RC 副本和临时产物置于树外。以下为计划验收，尚未执行 Auto 实现。

```powershell
python -B tools/dsh/verify.py check-source 007 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 007 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_007_cosmokit_time.py
```

- V-01 断言六个单位值、加载偏移、跨模块 setter 可见性和进程重启复位。getDateNumber(-1,0) 为 -1，偏移 −480、0、330 分别测午夜前后 1ms，反向转换核对日界。明确对照同一数字与 Date。
- V-02 1h30m0.5s 为 5400500ms。测 1week2days、分钟和秒的全名与缩写。1ms、逆序、重复单位、前导空格和空串均为 0。固定时钟测 parseDate('1s')、0s、空串、时间、月日加时间、ISO 与非法文本。
- V-03 在 1000、59500、3570000、84600000ms 各测阈值及 ±1ms、两种符号。-1500 得 -1s，后三个正阈值分别得 1m、1h、1d。闰日、年界、重复模板和毫秒 007 验证只替换一次。
- V-04 以 logger-console 两处调用串联真实时钟冒烟，再以固定时钟做严格重复。用向零截断日号、负半数远离零、全局替换模板的变体证明失败。记录区域环境未覆盖范围。

- V-05 回归编号 005、006。逐号替换上面的 compare 参数，运行受影响的 test_dsh 单测。要求真实 TS 与 Auto 进程成功、轨迹非空、用例名与数量匹配、first_diff 为空、A2R 派发且旧路径零派发。缺工具、必测跳过、来源不符或变体未被捕获均保留待验。上游原测和新增探针分列。

## 7. 验收标准

- AC-01 常量、时区状态与日期往返精确一致（V-01）。
- AC-02 解析、舍入和格式化在可复现时钟下对齐（V-02、V-03）。
- AC-03 真实时间调用、跨模块状态和错误变体均经验证（V-03、V-04）。
- AC-04 工作负责人完成 V-05、SD-01 和全部用例去向记录。独立复审重放 V-01～05 并比较上游控制流，合入负责人复核落地代码与证据身份。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-007/auto-musk`，分支 `plan-007-dev`。按 T 编号登记任务。Flash 指 DeepSeek Flash，仅在样例和期望冻结后派工。

- [x] T-01 核心负责人，前置 006 的 TS 变换入口。核验日期构造、舍入、时区以及可控时钟的最小双端探针，在真实部署环境记下 locale 基线。在 §9 写入实测、决策或阻塞（owner_stage: work，AC-01～03）。
- [x] T-02 定型后 Flash，前置 T-01。按 §5 建立映射、锁条目和探针，保存 V-01～04 的原始参照与失败输入（owner_stage: work，AC-01～03）。
- [x] T-03 核心负责人，前置 T-02。实现 Time 命名空间与模块状态、数字和日期分支，连通日志调用及隔离时钟。跑通新编号与 V-01～04（owner_stage: work，AC-01～03）。
- [x] T-04 Flash 执行回归并整理，核心负责人核签，前置 T-03。跑 V-05，补齐 SD-01、来源和首差异证据（owner_stage: work，AC-04）。
- [x] T-05 独立复审，前置 T-04。绑定提交和计划修订，独立在负时间、非整点偏移、重复模板和无效输入上复核，排除只支持固定返回值的测试时钟，出具结论（owner_stage: review，AC-01～04）。
- [x] T-06 合入负责人，前置 T-05 通过。按 AGENTS.md 在 rebase 前后执行 guard，快进、落地复验、发布报告、回标、归档和清理（owner_stage: merge，AC-04）。

## 9. 复审记录

- 2026-12-13，stage: new，PLAN-007 r1，outcome: pass，next: 确认 PLAN-006 的落地收据后进入 work T-01。已核对冻结版本与源码范围。实施和正式复审待执行。
- 2026-12-13，stage: work (T-01..T-04)，PLAN-007 r1：
  - T-01：实测确定部署环境基线 `locale=zh-CN`、`timeZone=Asia/Shanghai`、`getTimezoneOffset()=-480`、`toLocaleDateString()='2024/3/1'`；验证 Auto `i64`/`f64` 显式字面量、转换与 `clock_unix_ms()`+`clock_hi()`；识别 `a2x_sys_info_i32(2)` 返回常量 `0` 的桩实现缺陷，在 `D:/autostack/auto-lang` `master` 落地 commit `0ae057c86839e8f68447436daf7e56f6f0e2391b` 接入 Windows `GetTimeZoneInformation` / Unix `localtime_r`（含 `dsh_007_tz_offset.rs` 与全量 `ace-a2x-rust` 回归），重编 `D:/autostack/auto-man/target/debug/auto.exe`。
  - T-02～T-03：交付零运行时导入的纯 Auto `vendor/cosmokit/src/time.at`（6 个 `i64` 单位常量、模块加载偏移 `_timezone_offset`、`set/get_timezone_offset`、Euclidean `get_date_number` / `from_date_number`、有序 `parse_time`、V8 对齐 4 分支 `parse_date`、带符号半数进一 `format`、`to_digits` 与单次替换 `template`）、`time_consumer.at`（`logger-console/src/shared.ts`）、`time.spec.at`、`cosmokit-time.ts`、`cosmokit-time-types.ts`、`dsh.lock` `[leaves."007"]`、`time.toml`、`verify.py` `PLAN_SPECS["007"]` 与 `tests/test_dsh_007_cosmokit_time.py`。
  - T-04：`check-source 007` PASS（397 manifests / 9 vendor / 17 symbols）；`compare 007` PASS（4 cases / 4 traces，`first_diff: null`，`type_probe: 0`，`ts_driver: 0`，`bin_sha256=0fef5e35fa6bcb98`）；`unittest tests/test_dsh_007_cosmokit_time.py` 7/7 OK（含进程重启重置与截断除、负半远离零、全局模板替换三项变体负控）；V-05 回归 `compare 005`（4/6）、`compare 006`（4/4）及 `001`/`005`/`006` 单测 22/22 OK；已更新 SD-01。
- 2026-12-13，stage: review (T-05)，PLAN-007 r1，reviewed_commit: `43023fe28d31fdb16b5e65cb90d6057e49a0bbb9`，outcome: `pass`，blocking_findings: `0`。独立复审重放 `check-source 007`、`compare 007`（`bin_sha256=8e142af7c38ce986`）、`test_dsh_007_cosmokit_time.py` 7/7 OK、`compare 006`，并独立实测负时间戳、非整点偏移（`330`/`-570`/`225`/`0`）、重复模板、非法输入与真实壁钟推进（`GetTimeZoneInformation` 对齐），产出 [`docs/reviews/007-dsh-cosmokit-time.md`](../../reviews/007-dsh-cosmokit-time.md)。
- 2026-12-13，stage: merge (T-06)，发布 [`docs/reports/007-dsh-cosmokit-time.md`](../../reports/007-dsh-cosmokit-time.md)，回标 `docs/roadmaps/native-harness.md` 并将本计划归档至 `docs/plans/archived/007-dsh-cosmokit-time.md`。

## 10. 待澄清事项

标准库负责人核准日历、locale 和非法日期的可支持范围。跨区域解析依赖引擎时固定目标环境重放，不能把本机默认格式推断为所有平台。
