# PLAN-007 交付报告 · CosmoKit Time 时间解析、偏移与格式化

> 2026-12-13。[归档 Plan](../plans/archived/007-dsh-cosmokit-time.md) · [独立复审](../reviews/007-dsh-cosmokit-time.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md) · [符号映射](../../upstream/maps/vendor/cosmokit/src/time.toml)

## 交付范围

- **纯 Auto 原生模块**：[`vendor/cosmokit/src/time.at`](../../vendor/cosmokit/src/time.at)，全程 **零手写 Rust/FFI 代码**（无 `use.rs` / `extern "C"`）且 **零运行时导入**（`expected_static_imports = []`），逐分支镜像 `9c2670d3bce5275e0d1610272958121af87787bb:vendor/cosmokit/src/time.ts`：
  - 6 个 `i64` 单位常量：`millisecond`（`1`）、`second`（`1000`）、`minute`（`60000`）、`hour`（`3600000`）、`day`（`86400000`）、`week`（`604800000`）；
  - 模块加载期时区状态：`_timezone_offset` 在模块初始化时从真实 OS 本地时区（`0 - (sys_info_i32(2) / 60)`）初始化，匹配 ECMAScript `new Date().getTimezoneOffset()`，并通过 `set_timezone_offset` / `get_timezone_offset` 跨模块共享与进程重启自动复位；
  - `get_date_number` / `from_date_number`：通过显式 `has_offset` 区分未传参与显式 `0` 偏移（显式 `0` 永不被模块偏移覆盖），采用 Euclidean 向下取整 `floor_div_i64` 计算负时间戳与午夜 ±1ms 日界，并用 Howard Hinnant `civil_from_days` / `days_from_civil` 实现纯 `i64` 公历转换；
  - `parse_time`（`f64`）：严格按序解析可选 `w/d/h/m/s`（含缩写、复数与小数 `\d+(?:\.\d+)?`），对 `1ms`、逆序、重复单位、前导空格、空串与余留字符返回 `0`；
  - `parse_date`：完整对应 4 条分支（非零时长加 `now`、`/^\d{1,2}(:\d{1,2}){1,2}$/` 本地当日、`/^\d{1,2}-\d{1,2}-\d{1,2}(:\d{1,2}){1,2}$/` 复现 V8 两位数月日冲突拒写与单位数回落、空串回落 `now` 与 ISO-8601 + ES `MakeDay` 月内 1..31 日溢出进位）；
  - `format`、`to_digits` 与 `template`：`format` 对齐 `day - hour/2`、`hour - minute/2`、`minute - second/2`、`second` 阈值与带符号 `Math.round(x) = floor(x + 0.5)`（`-1500 -> "-1s"`，`1500 -> "2s"`）；`to_digits` 采用字符串左补 `'0'`；`template` 按 `yyyy`、`yy`、`MM`、`dd`、`hh`、`mm`、`ss`、`SSS` 顺序逐一仅替换首次匹配。
- **消费者接线与差分验证**：
  - `vendor/cosmokit/tests/time_consumer.at`：镜像 `vendor/logger-console/src/shared.ts:79,93` 的 `render_log_time_with_date` / `render_log_time_now`（调用 `Time.template`）与 `render_log_diff`（调用 `Time.format`），并验证跨模块 `timezone_offset` setter/getter 状态同步；
  - `vendor/cosmokit/tests/time.spec.at` 与 `tools/dsh/probes/cosmokit-time.ts`：4 组 `TRACE|` 对照用例（常量/时区/日界往返、`parseTime` 与可控固定时钟 `parseDate`、阈值/负半数舍入/`toDigits`/闰日年界单次替换模板、`logger-console` 真实壁钟冒烟与固定回放）；
  - `tools/dsh/probes/cosmokit-time-types.ts`：`tsc --noEmit --strict` 正反类型探针；
  - `upstream/dsh.lock`（`[leaves."007"]`）、`upstream/maps/vendor/cosmokit/src/time.toml`、`tools/dsh/verify.py`（`PLAN_SPECS["007"]` 沿用 `ts_node_flags=("--experimental-transform-types",)`）、`tests/test_dsh_007_cosmokit_time.py`（7 项测试，含独立进程重启复位与截断除、负半远离零、全局模板替换 3 项变体负控）。
- **设计同步与路线更新**：更新 `docs/designs/014-native-harness.md` §2.1（`SD-01`）与 `docs/roadmaps/native-harness.md` R2-A `PLAN-007` 状态。

## 上游 `auto-lang` 修复与语言边界

- **前置修复落地**：`vendor/cosmokit/src/time.at` 模块级默认偏移初始化暴露 `ace-a2x-rust/src/rt_sys_ext.rs` 中 `a2x_sys_info_i32(2)` 返回常量 `0` 的桩实现缺口。已在 `D:/autostack/auto-lang` `master` 落地 commit `0ae057c86839e8f68447436daf7e56f6f0e2391b`（`fix(a2x-rust): implement real OS local UTC offset in a2x_sys_info_i32(2)`，Windows 接入 `GetTimeZoneInformation`、Unix 接入 `localtime_r`），新增回归测试 `crates/a2x-rust/tests/dsh_007_tz_offset.rs`，全量 `ace-a2x-rust` 测试通过后重编 `D:/autostack/auto-man/target/debug/auto.exe`。
- **工具链版本**：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`AUTO_ACE_RUST=ace`，`a2r_dispatches = 1, legacy_dispatches = 0`），`rustc 1.98.0 (88d9e12ae 2026-08-18)`，`node v25.2.1`，`pnpm 11.6.0`。
- **已知差异归档（`time.toml` `[gaps]`）**：
  1. Auto 纯 `i64` 公历解析覆盖 ISO-8601、`H:M(:S)` 与 `M-D-H:M(:S)`（含 V8 两位数月日与溢出行规则），不接入主机 ICU 任意英文文本格式（如 `'Feb 29 2024'`）解析；
  2. 固定时钟对照基线在 `zh-CN` / `Asia/Shanghai`（`getTimezoneOffset() == -480`、`toLocaleDateString() == '2024/3/1'`）实测冻结，其余区域格式语义依宿主 JS 运行时独立重放。

## 提交记录（`plan-007-dev`）

| 提交 | 内容 |
|---|---|
| `43023fe` | `feat(dsh-007)`: 纯 Auto `time.at`、`time_consumer.at`、`time.spec.at`、TS 运行与类型探针、`dsh.lock` / `time.toml`、`verify.py`、`test_dsh_007_cosmokit_time.py`、`SD-01` 与 Plan 状态（11 files, +1944/-6） |
| 后续文档提交 | `T-05` 独立复审报告（`docs/reviews/007-dsh-cosmokit-time.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/007-dsh-cosmokit-time.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 常量、时区状态与日期往返 | 达成 | 6 项单位常量一致；初始偏移等于 OS 本地时区（`-480`）且进程重启自动复位；`getDateNumber(-1, 0) == -1`、`-480/0/330` 午夜 ±1ms、非整点偏移 `330/-570/225` 与显式 `0` 不回落均与 RC 一致 |
| AC-02 解析、舍入和格式化 | 达成 | `parseTime('1h30m0.5s') == 5400500`、缩写/复数/逆序/重复/`1ms`/空格及固定时钟 `parseDate` 全对齐；`1000/59500/3570000/84600000` ±1ms 与双符号、`-1500 == '-1s'`、`toDigits`、闰日年界和重复模板单次替换全同 |
| AC-03 真实时间、消费者与变体负控 | 达成 | `logger-console` `template` + `format` 真实壁钟冒烟与固定回放通过；`wall_now_ms()` 实测在宿主 `[t0, t1]` 窗口推进；截断日号、负半远离零、全局模板替换与删除符号/错版本/篡改 blob 全被拦截 |
| AC-04 回归、SD-01 与独立复审 | 达成 | V-05 回归（`compare 005/006` 及 `001`/`005`/`006` 单测 22/22）全通过；T-05 独立复审（`reviewed_commit: 43023fe28d31fdb16b5e65cb90d6057e49a0bbb9`）`outcome: pass`，0 阻塞项；主干 `--ff-only` 落地复验全通过 |

## 实测命令

开发阶段（`43023fe`）、独立复审（`43023fe`）及主干落地（`main`）均验证以下命令通过：

1. `python -B tools/dsh/verify.py check-source 007 --repo D:/github/deepseek-harness` -> `check-source PASS plan=007 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=17`
2. `python -B tools/dsh/verify.py compare 007 --repo D:/github/deepseek-harness` -> `compare PASS plan=007 vitest=skip(probe) auto_cases=4 traces=4`（`exits.type_probe=0`、`exits.ts_driver=0`、`a2r_dispatches=1`、`legacy_dispatches=0`、`first_diff=null`）
3. `python -B -m unittest -v tests/test_dsh_007_cosmokit_time.py` -> `Ran 7 tests ... OK`
4. `python -B -m unittest -v tests/test_dsh_001_deque.py tests/test_dsh_005_cosmokit_array.py tests/test_dsh_006_cosmokit_string.py` -> `Ran 22 tests ... OK`
5. `python -B tools/dsh/verify.py compare 005` / `006` -> 全部 `compare PASS`
6. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-007/auto-musk` -> `wt-guard: clean`
