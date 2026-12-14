---
plan: PLAN-014
plan_id: PLAN-014
plan_revision: 2
stage: review
task_id: T-06
commit: "faae5d6abdbc03ad2f66487ab0cc9cc93aee3b7b"
reviewed_commit: "faae5d6abdbc03ad2f66487ab0cc9cc93aee3b7b"
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: "9c2670d3bce5275e0d1610272958121af87787bb"
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-14
---

# PLAN-014 独立复审报告 · 时间精度、无效日期和区域环境

> **复审结论**：**`outcome: pass`**（`commit: faae5d6abdbc03ad2f66487ab0cc9cc93aee3b7b`，`plan_revision: 2`，`blocking_findings: 0`，无阻塞项，含 4 项非阻塞提示）。

- **Plan**：[014-dsh-time-precision.md](../plans/014-dsh-time-precision.md)（`plan_id: PLAN-014`，`plan_revision: 2`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～05、`Invalid Date` vs `Epoch 0` 混合核查、TZ/env 诚实性核查）
- **Worktree**：`D:/autostack/.wt/musk-014/auto-musk`（分支 `plan-014-dev`）
- **提交范围**：`faae5d6abdbc03ad2f66487ab0cc9cc93aee3b7b`（`feat(dsh-014): restore subsecond time precision, Invalid Date NaN propagation, and real TZ/env checks`，11 files changed, +1091/-145）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；`vendor/cosmokit/src/time.ts` blob `6f9065493e56e8a5592704858a51a5d25f605a88`；`vendor/cosmokit/src/index.ts` blob `b6b7144168ae62cf1242fe051baa4ba35babcaa7`）
- **复审约束遵守**：未编辑任何源码、探针、规范、映射、测试或设计文件；全部命令均在 `D:/autostack/.wt/musk-014/auto-musk` 或以 `--root D:/autostack/.wt/musk-014/auto-musk --repo D:/github/deepseek-harness` 并使用 `python -B` 执行；临时独立编译校验在 `$env:TEMP` 中完成并清理；唯一写入文件为本复审报告 `docs/reviews/014-dsh-time-precision.md`。

---

## 1. 提交卫生与范围核查

1. **`git -C D:/autostack/.wt/musk-014/auto-musk show --stat faae5d6abdbc03ad2f66487ab0cc9cc93aee3b7b`**（退出码 0）：
   - 仅改动 11 个文件：`docs/designs/014-native-harness.md`、`docs/plans/014-dsh-time-precision.md`、`tests/test_dsh_007_cosmokit_time.py`、`tests/test_dsh_011_verify_contract.py`、`tests/test_dsh_014_time_precision.py`、`tools/dsh/probes/cosmokit-time.ts`、`upstream/maps/vendor/cosmokit/src/index.toml`、`upstream/maps/vendor/cosmokit/src/time.toml`、`vendor/cosmokit/src/index.at`、`vendor/cosmokit/src/time.at`、`vendor/cosmokit/tests/time.spec.at`。
   - `git status --short --branch` 为干净的 `## plan-014-dev`。
2. **禁止项与隔离边界扫描**：
   - 重解析点（junction / symlink）：`[]`（零 reparse point）。
   - `use.rs`：零出现（仅 `tools/dsh/verify.py` 的 `forbidden_tokens` 禁用规则列表包含 `"use.rs"`、`extern "C"` 字符串）。
   - `vendor/cosmokit`、`tools/dsh`、`tests/test_dsh_014_time_precision.py` 内 `extern "C"`：零出现（纯 Auto 实现，零 FFI）。
   - `vendor/cosmokit/src/time.at` 零运行时导入（`upstream/dsh.lock` `expected_static_imports = []`）。
   - `tests/test_dsh_011_verify_contract.py` 中 015～016 遗留反例 `#4`～`#6`（`from_base64_urlsafe`、`from_hex_fallback`、`url_ipv6_eq`）未被触碰并继续由 `verify.first_trace_diff` 检出差异；反例 `#1`～`#3`（`format_frac`、`template_invalid`、`date_number_invalid`）已与 `#7`（`volatile_sparse_hole`）一起闭合。

---

## 2. 独立验证命令与原样结果

| 检查项 | 命令 | 退出码 | 实测输出摘要 |
|---|---|---|---|
| `check-source 007` | `python -B D:/autostack/.wt/musk-014/auto-musk/tools/dsh/verify.py check-source 007 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-014/auto-musk` | 0 | `check-source PASS plan=007 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=17 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-007-tifxgzcy` |
| `compare 007` | `python -B D:/autostack/.wt/musk-014/auto-musk/tools/dsh/verify.py compare 007 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-014/auto-musk` | 0 | `compare PASS plan=007 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=7b299ad2522b5d0c out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-007-66hllu36`；回执 `exits={pnpm_install:0, vitest:null, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `check-source 010` | `python -B D:/autostack/.wt/musk-014/auto-musk/tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-014/auto-musk` | 0 | `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-010-e0vsfclg` |
| `compare 010` | `python -B D:/autostack/.wt/musk-014/auto-musk/tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-014/auto-musk` | 0 | `compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=7db97f0bf216496c out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-010-5s3g1jq8`；回执 `exits={pnpm_install:0, vitest:null, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| 014+011+007+010 单测 | `Push-Location D:/autostack/.wt/musk-014/auto-musk; python -B -m unittest -v tests/test_dsh_014_time_precision.py tests/test_dsh_011_verify_contract.py tests/test_dsh_007_cosmokit_time.py tests/test_dsh_010_cosmokit_index.py; Pop-Location` | 0 | `Ran 20 tests in 1007.840s` — `OK`（014 4/4、011 4/4、007 7/7、010 5/5 全通） |

---

## 3. 逐项验收复核（AC-01～AC-04 与 V-01～V-05）

### AC-01 / V-01：亚秒精度、`parseTime` 未截断与非对称舍入

- **`vendor/cosmokit/src/time.at`**：
  - 内建零依赖 `js_number_to_string(x f64)`（按 ES262 `Number::toString` 处理 `NaN`、`Infinity`、`-Infinity`、`-0 -> "0"`、定点小数与科学计数法阈值）。
  - `format(ms f64)` 在 `abs_ms < 1000.0d` 路径使用 `js_number_to_string(ms) + "ms"`（替代旧 `.to(i64)` 截断），在 `>= 1000.0d` / `59500.0d` / `3570000.0d` / `84600000.0d` 保持 `js_round_f64 = js_floor_f64(x + 0.5d)` 非对称舍入（`1.5ms`、`0.5ms`、`-0.125ms`、`-0 -> 0ms`、`1500 -> 2s`、`-1500 -> -1s`），并提供 `format_nan` / `format_pos_inf` / `format_neg_inf`。
  - `parse_time(source Str)` 返回 `f64`（`0.0005s -> 0.5`、`0.000125s -> 0.125`），而 `parse_date` 在 `current_now_ms().to(f64) + parsed` 上执行 `TimeClip`（`±8.64e15` 与 `.to(i64)` 截断）。
- **探针与测试驱动核查（无差异清洗）**：
  - `tools/dsh/probes/cosmokit-time.ts` 已移除 `Math.trunc(Time.parseTime(s))`，直接以 `Time.parseTime(s)` 原值数组输出至 `TRACE|`（仅在 `dateResultLabel(d: Date)` 内对 `Date.getTime()` 做整数标记或 `'NaN'`）。
  - `vendor/cosmokit/tests/time.spec.at` 使用 `List<f64>` + `json_f64_arr` 经 `js_number_to_string` 序列化 `parse_time`（`0.5`、`0.125`）。
  - `tools/dsh/verify.py` 的 `_first_json_value_diff` 严格比较原始 JSON 数值（`float(ts_val) == float(auto_val)`）、字符串与类型，不清洗小数或 `"NaN"` 差异。

### AC-02 / V-02：`Invalid Date` 与 `Epoch 0` 区分及模板求值

- **`DateNumber` 与 `TimeClip`**：
  - `JsDate.from_ms(ms_val i64)` 对 `|ms_val| > 8640000000000000i64` 返回 `JsDate.invalid()`。
  - `get_date_number(date JsDate, has_offset bool, offset int)` 对 `!date.valid` 返回 `DateNumber.nan()`（`valid = false`，`to_js_str() == "NaN"`），不再回退 `0`；`from_date_number_val(dn DateNumber, ...)` 对 `!dn.valid` 返回 `JsDate.invalid()`。
- **`template` 无效日期组件求值**：
  - 当 `!time.valid` 时，按 `yyyy -> "NaN"`、`yy -> "N"`、`MM/dd/hh/mm/ss -> to_digits_str("NaN", 2)`、`SSS -> to_digits_str("NaN", 3)` 顺序调用 `replace_first` 各替换一次：`"yyyy-MM"` 得 `"NaN-NaN"`，`"yyyy-yy-MM-dd hh:mm:ss.SSS yyyy hh"` 得 `"NaN-N-NaN-NaN NaN:NaN:NaN.NaN yyyy hh"`（与上游 JS `String(NaN)` / `.slice(2)` / `padStart` 完全对齐）。
- **独立 `$env:TEMP` 双端混合验证（`Invalid Date` vs `Epoch 0`）**：
  - 在 `$env:TEMP` 独立编译并运行包含 `JsDate.invalid()` 与 `JsDate.from_ms(0i64)` 混合调用的 Auto 原生包（A2R proof：`engine: "a2r", a2r_dispatches: 1, legacy_dispatches: 0`），并与 `D:/github/deepseek-harness@9c2670d3` 抽出的 `vendor/cosmokit/src/time.ts` 在 `TZ=UTC`、`TZ=Asia/Shanghai`、`TZ=America/New_York` 三个隔离进程中逐字符对照 `getDateNumber`（显式 `0`/`-480`/`330` 及默认偏移）、`fromDateNumber` 往返、`template("yyyy-MM", ...)`、`template("yyyy-yy-MM-dd hh:mm:ss.SSS yyyy hh", ...)`、`format(0.5 / -0.125 / -0)` 及 `parseTime("0.0005s")`：
    - `TZ=UTC`：`MIX|NaN|0|NaN|0|NaN|-1|NaN|0|NaN|0|NaN|0|NaN-NaN|1970-01|NaN-N-NaN-NaN NaN:NaN:NaN.NaN yyyy hh|1970-70-01-01 00:00:00.000 yyyy hh|0.5ms|-0.125ms|0ms`、`PT|0.5`（TS 与 Auto 全同）。
    - `TZ=Asia/Shanghai`：`MIX|NaN|0|NaN|0|NaN|-1|NaN|0|NaN|0|NaN|-28800000|NaN-NaN|1970-01|NaN-N-NaN-NaN NaN:NaN:NaN.NaN yyyy hh|1970-70-01-01 08:00:00.000 yyyy hh|0.5ms|-0.125ms|0ms`、`PT|0.5`（TS 与 Auto 全同）。
    - `TZ=America/New_York`：`MIX|NaN|0|NaN|0|NaN|-1|NaN|-1|NaN|0|NaN|-68400000|NaN-NaN|1969-12|NaN-N-NaN-NaN NaN:NaN:NaN.NaN yyyy hh|1969-69-12-31 19:00:00.000 yyyy hh|0.5ms|-0.125ms|0ms`、`PT|0.5`（TS 与 Auto 全同，确认 `Epoch 0` 在美东为 `-1`/`1969-12` 而 `Invalid Date` 仍全保留 `"NaN"`）。
  - 独立调用 `verify.first_trace_diff` 验证差异不被清洗：`gdn` `"NaN"` vs `"0"` 报 `$.gdn NaN 0`，`pt` `0.5` vs `0` 报 `$.pt 0.5 0`，`fmt` `"1.5ms"` vs `"1ms"` 报 `$.fmt 1.5ms 1ms`。

### AC-02 & AC-03 / V-03：真实 `TZ`/环境采集、ISO 与 DST 分进程对照

- **环境标志诚实性**：
  - `tools/dsh/probes/cosmokit-time.ts` 与 `vendor/cosmokit/tests/time.spec.at` 均已去除 `"locale_tag_present":true` 常量。
  - `compare 007` 实际采集原始输出（来自 `C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-007-66hllu36`）：
    - TS 侧：`TS_ENV|locale=zh-CN|tz=Asia/Shanghai|tz_offset=-480|clock_ms=1797254638340`
    - Auto 侧：`AUTO_ENV|tz_env=|locale_env=|tz_offset=-480|os_tz=-480|clock_ms=1797254640241`
  - Auto 侧通过纯 Auto `env_get_w16` 如实输出进程 `TZ` 与 `LC_ALL`/`LC_TIME`/`LANG`（宿主未设环境变量时为空字符串），并回退 `sys_info_i32(2)` 得真实本地偏移 `-480`；设置 `TZ` 后 `wall_tz_offset_min_at` 覆盖 `UTC`/`Etc/UTC`/`GMT`/`Etc/GMT`/`Z`、`Asia/Shanghai`（及东八区常见名）、`Asia/Tokyo`、`Asia/Kolkata` 与 `America/New_York`（`ny_tz_offset_at` 按 2007+ 美东夏令时规则切换 240/300）。
- **ISO 解析补全与诚实缺口**：
  - `try_parse_iso_datetime` 补全 `YYYY`（4 位）与 `YYYY-MM`（7 位），并与 `YYYY-MM-DD`、本地/`Z`/`±HH:MM`、闰日（`2024-02-29`）及 V8 溢出（`2024-02-30`、`2023-02-29`）在 `compare 007` 与 `test_v03` 三时区对照全同。
  - 未实现的任意 IANA 时区数据库与英文自然语言日期已在 `upstream/maps/vendor/cosmokit/src/time.toml` `[gaps]` 如实保留。

### AC-03 / V-04：日志消费者与负控验证

- `tests/test_dsh_014_time_precision.py`（`test_v04_logger_consumer_subsecond_and_negative_controls`）与 `vendor/cosmokit/tests/time_consumer.at` / `consumer_cordis_logger.at` 通过 `index.at` 与直接模块路径验证亚秒日志增量（`+1.5ms`、`+-0.125ms`、`+-1s`）与无效日期模板（`NaN-NaN`）。
- 四组负控全部触发预期失败：恢复 `<1000ms` 整型截断（`compare 007` 报 `divergence`）、`Invalid Date` 回落 `DateNumber.of(0)`（`compare 007` 报 `divergence`）、`template` 无效日期早退回原模板（`compare 007` 报 `divergence`）、伪造模块时区偏移 `0`（`TZ=Asia/Shanghai` 隔离运行不等于 `-480`）。

### AC-04 / V-05 & SD-01：全量回归与规范增量

- `007` 与 `010` 的 `check-source` 与 `compare` 全部退出码 0；`index.toml` 将新增辅助类型与函数登记在 `[[type_exports]]`，保持 `expected_runtime_export_count = 40` 精确计数。
- `docs/designs/014-native-harness.md` §2.1 已按 SD-01 更新 `vendor/cosmokit/src/time.ts` 实测范围与 014 报告链接，并保留 007 交付记录与 `[gaps]` 引用。

---

## 4. 非阻塞提示（S4 Notes）

1. **未调用辅助函数**：`vendor/cosmokit/src/time.at:110-124` 定义了 `days_in_month(y int, m int)` 但未被调用（`make_utc_js_date` / `make_local_js_date` 保留与 V8 一致的日历溢出行为，如 `2023-02-29 -> 2023-03-01`），后续整理可按需移除死代码或保留注释说明。
2. **直接对 `±Infinity` 调用 `format(ms)`**：`format(ms f64)`（`time.at:978-993`）对 `NaN` 通过 `< 1000.0d` 落入 `js_number_to_string(ms) + "ms"` 得 `"NaNms"`，但 `±Infinity` 会命中 `abs_ms >= 84600000.0d` 分支而在 `.to(i64)` 处饱和而非返回 `"Infinityd"`/`"-Infinityd"`；目前由显式公开的 `format_pos_inf()` / `format_neg_inf()` 覆盖（已在 `test_v01` 验证），后续可顺手在 `format()` 入口增加无穷大分支以免误用。
3. **`read_env_var` 缓冲区长度上界**：`time.at:35-46` 固定分配 `512` 字节（256 个 UTF-16 码元）并按 `j < got` 读取；对于短环境变量名值（`TZ`/`LC_ALL`/`LC_TIME`/`LANG`）安全且正常 `mem_free`，若未来用于读取超长环境变量且 `env_get_w16` 返回所需总长度而非截断长度，建议增加 `got < 256` 上界裁剪或二次扩容。
4. **Windows 默认空 `TZ`/`LANG` 下的环境差异说明**：在未显式设置 `TZ` / `LC_*` 的 Windows 宿主上，`TS_ENV` 通过 `Intl.DateTimeFormat().resolvedOptions()` 报告 `locale=zh-CN|tz=Asia/Shanghai`，而 `AUTO_ENV` 如实报告 `tz_env=|locale_env=` 并从 `sys_info_i32(2)` 取得一致的 `tz_offset=-480`；设置 `TZ` 后的隔离进程三时区实测双端输出完全一致。
