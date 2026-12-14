# PLAN-014 交付报告 · 时间精度、无效日期和区域环境

> 2026-12-14。[归档 Plan](../plans/archived/014-dsh-time-precision.md) · [独立复审](../reviews/014-dsh-time-precision.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-next) · [time 映射](../../upstream/maps/vendor/cosmokit/src/time.toml) · [index 映射](../../upstream/maps/vendor/cosmokit/src/index.toml)

## 交付范围

- **纯 Auto `DateNumber`、ES262 `TimeClip` 与 `js_number_to_string` 亚秒精度（[`vendor/cosmokit/src/time.at`](../../vendor/cosmokit/src/time.at)）**：
  - 引入 `DateNumber`（`valid bool`、`value int`、`to_js_str()`）与 `from_date_number_val`；`get_date_number`/`get_date_number_ms`/`get_date_number_now` 对 `Invalid Date` 返回 `DateNumber.nan()`（`to_js_str() == "NaN"`），不再回落 `0`，并覆盖 `TimeClip` 边界（`|ms| > 8640000000000000i64` 返回 `JsDate.invalid()`）。
  - 在保持 `time.at` 零导入的前提下内建 ES262 §6.1.6.1.20 `js_number_to_string(x f64)`，`format(ms f64)` `< 1000ms` 分支由 `.to(i64)` 截断改为 `js_number_to_string(ms) + "ms"`（`1.5ms`、`-0.125ms`、`0.5ms`、`-0.0d -> 0ms`），保留 4 级阈值与非对称 `js_round_f64 = js_floor_f64(x + 0.5d)`，补充 `format_nan`、`format_pos_inf`、`format_neg_inf`。
  - `to_digits` 扩展 `to_digits_str`、`to_digits_f64`、`to_digits_nan`；`template(tpl, time)` 对 `!time.valid` 按 `yyyy -> "NaN"`、`yy -> "N"`、`MM/dd/hh/mm/ss -> to_digits_str("NaN", 2)`、`SSS -> to_digits_str("NaN", 3)` 顺序单次替换（`"yyyy-MM"` 得 `"NaN-NaN"`）。
  - `try_parse_iso_datetime` 补全 `YYYY` 与 `YYYY-MM` 解析；`parse_date` 在持续时间加法路径按 ES262 `TimeClip` 截断并校验 `±8.64e15`，而 `parse_time` 保持未截断 `f64`（`0.0005s -> 0.5`、`0.000125s -> 0.125`）。
- **纯 Auto 真实 `TZ`/locale 环境采集与夏令时（[`vendor/cosmokit/src/time.at`](../../vendor/cosmokit/src/time.at) / [`vendor/cosmokit/src/index.at`](../../vendor/cosmokit/src/index.at)）**：
  - 使用现有平台原语 `env_get_w16` 实现 `read_env_var`、`wall_tz_name`、`wall_locale_env`（依次探测 `LC_ALL`/`LC_TIME`/`LANG`）与 `wall_tz_offset_min_at(utc_ms)`；识别 `UTC`/`Etc/UTC`/`GMT`/`Etc/GMT`/`Z`、`Asia/Shanghai`（及东八区常见名）、`Asia/Tokyo`、`Asia/Kolkata` 与 `America/New_York`（2007+ US DST 3 月第二个周日 07:00 UTC 与 11 月第一个周日 06:00 UTC 切换），未设置或未映射区域回退 OS `sys_info_i32(2)`。
  - 同步在 `index.at` 重导出 `DateNumber`、`from_date_number_val`、`to_digits_*`、`format_nan`/`_pos_inf`/`_neg_inf`、`wall_tz_*`/`wall_locale_env`（登记为 `index.toml` `[[type_exports]]`，保持 40 项运行时导出计数）。
- **去伪存真与审计反例闭合（#1～#3）**：
  - [`tools/dsh/probes/cosmokit-time.ts`](../../tools/dsh/probes/cosmokit-time.ts) 与 [`vendor/cosmokit/tests/time.spec.at`](../../vendor/cosmokit/tests/time.spec.at) 移除 `Math.trunc(Time.parseTime(s))` 截断与 `"locale_tag_present":true` 常量，分别输出诚实 `TS_ENV|` / `AUTO_ENV|` 遥测，并补齐亚秒、`NaN` 模板/日号、`toDigits(NaN)`、`YYYY`/`YYYY-MM`/带偏移 ISO 与 `logger-console` 亚秒调用。
  - [`tests/test_dsh_011_verify_contract.py`](../../tests/test_dsh_011_verify_contract.py)：第 1～3 项审计反例（`format_frac: "1.5ms"`、`template_invalid: "NaN-NaN"`、`date_number_invalid: "NaN"`）转为双向相等断言（现已闭合 4/7，仅余 `#4`～`#6` 交 `015`～`016`）。
  - [`tests/test_dsh_014_time_precision.py`](../../tests/test_dsh_014_time_precision.py)：4 项正反验收覆盖 `V-01`–`V-04`（含 `TZ=UTC`/`Asia/Shanghai`/`America/New_York` DST 隔离进程对照与 4 项负控）。

## 提交记录（`plan-014-dev`）

| 提交 | 内容 |
|---|---|
| `faae5d6` | `feat(dsh-014): restore subsecond time precision, Invalid Date NaN propagation, and real TZ/env checks`（11 files, +1091/-145：`time.at`、`index.at`、`cosmokit-time.ts`、`time.spec.at`、`time.toml`、`index.toml`、`test_dsh_007`、`test_dsh_011`、`test_dsh_014`、`014-native-harness.md` SD-01 及 Plan r2） |
| 后续文档提交 | `T-06` 独立复审（`docs/reviews/014-dsh-time-precision.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/014-dsh-time-precision.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 时长小数与舍入精度 | 达成 | `compare 007` 零差异；`format(1.5)=="1.5ms"`、`format(-0.125)=="-0.125ms"`、`format(-0)=="0ms"`、`format(1500)=="2s"`、`format(-1500)=="-1s"`；`parseTime('0.0005s')==0.5`、`parseTime('0.000125s')==0.125`；`format_nan/pos_inf/neg_inf` 与 RC 全同 |
| AC-02 无效日期、真实区域与显式偏移 | 达成 | `getDateNumber(Invalid Date, 0)=="NaN"` vs `Date(0)==0`、`template('yyyy-MM', Invalid Date)=="NaN-NaN"` 与全占位模板 `"NaN-N-NaN-NaN NaN:NaN:NaN.NaN yyyy hh"` 双端全同；`test_v03` 在 `TZ=UTC`/`Asia/Shanghai`/`America/New_York` 隔离进程包含美东春/秋 DST 切换与 `YYYY`/`YYYY-MM` 解析全部一致；`"locale_tag_present":true` 与 `Math.trunc` 已清除 |
| AC-03 日志消费者与负控验证 | 达成 | `index.at` 与 `time_consumer.at` 双端对照亚秒日志增量（`+1.5ms`、`+-0.125ms`）与无效日期模板一致；恢复整数截断、无效日期回 fallback `0`/原模板及伪造本地偏移 `0` 四项负控全部失败；第 1～3 项审计反例在 `test_dsh_011` 闭合 |
| AC-04 `V-05` 回归、`SD-01` 与独立复审 | 达成 | `check-source` & `compare` `007`/`010` 全部 `PASS`；`unittest` `007/010/011/014` `Ran 20 tests in 933.879s — OK`；`T-06` 独立复审（`faae5d6abdbc03ad2f66487ab0cc9cc93aee3b7b`，含 `$env:TEMP` `Invalid Date` + `Epoch 0` 混合核查与 `1007.840s` 复跑 20/20）`outcome: pass`，`blocking_findings: 0`；主干 `--ff-only` 落地复验通过 |

## 实测命令

1. `python -B tools/dsh/verify.py check-source 007 --repo D:/github/deepseek-harness` & `compare 007` -> `PASS`（`symbols=17`，`auto_cases=4 traces=4`，`first_diff=null`，`engine=a2r`，`a2r_dispatches=1`，`legacy_dispatches=0`）
2. `python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness` & `compare 010` -> `PASS`（`symbols=41`，`auto_cases=4 traces=4`，`first_diff=null`，`engine=a2r`，`a2r_dispatches=1`，`legacy_dispatches=0`）
3. `python -B -m unittest -v tests/test_dsh_007_cosmokit_time.py tests/test_dsh_010_cosmokit_index.py tests/test_dsh_011_verify_contract.py tests/test_dsh_014_time_precision.py` -> `Ran 20 tests in 933.879s — OK`
4. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-014/auto-musk` -> `wt-guard: clean`
