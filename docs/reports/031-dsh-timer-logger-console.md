# PLAN-031 交付报告 · Cordis Timer 定时服务与 Console 日志适配器

> 2026-12-17。[归档 Plan](../plans/archived/031-dsh-timer-logger-console.md) · [独立复审](../reviews/031-dsh-timer-logger-console.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-a--装配底座loader--group--timer--logger-console--include) · [timer 映射](../../upstream/maps/vendor/timer/src/index.toml) · [shared 映射](../../upstream/maps/vendor/logger-console/src/shared.toml) · [index 映射](../../upstream/maps/vendor/logger-console/src/index.toml) · [browser 映射](../../upstream/maps/vendor/logger-console/src/browser.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `vendor/timer/src/index.ts`（blob `8d133e5c7ffab583e4612d51217d203b7913de72`）
  - `vendor/logger-console/src/shared.ts`（blob `942bc54746bdbc8e88cc45eb8519cafa73445085`）
  - `vendor/logger-console/src/index.ts`（blob `3ed272a9eca45f1f50b1b571c1e202b24eeec0cc`）
  - `vendor/logger-console/src/browser.ts`（blob `e77ec3c3fb1417c2c59414af1b5c640c663657a6`）
  - 原测 `scripts/cordis-timer.spec.ts`（7 项 Vitest，blob `f2eb2583524e1f0c306561888a42f83db8dc5dcd`）
- **阶段里程碑**：本计划交付 `@deepseek-ai/cordis-plugin-timer` 1/1 与 `@deepseek-ai/cordis-plugin-logger-console` 3/3，累计覆盖 `vendor/cosmokit`、`vendor/schemastery`、`vendor/cordis`、`vendor/loader`、`vendor/group`、`vendor/timer`、`vendor/logger-console` 共 7 个底层依赖包，交接 R3-A 收官片 `PLAN-032`（`vendor/include`）。

## 交付范围

- **Cordis Timer 定时服务（[`vendor/timer/pac.at`](../../vendor/timer/pac.at)、[`vendor/timer/src/index.at`](../../vendor/timer/src/index.at)）**：
  - 完整镜像 `TimerService`：`Service.construct("timer")` 与 `ctx.reflect.mixin('timer', ['timeout', 'interval', 'throttle', 'debounce', 'setTimeout', 'setInterval'])`，所有方法经 `this.ctx.fiber().effect(...)` 绑定调用方上下文清理；涵盖 `timeout` 回调/Promise 两态（含 `finally(dispose)` 与销毁拒绝 `"Context has been disposed"`）、`interval` 回调/`AsyncIterableIterator`（`next`/`return`/`throw`/`[Symbol.asyncIterator]`、FIFO tick 与销毁拒绝）、`throttle`（含 `noTrailing` 与 `.dispose()`）及 `debounce`。
  - 内置纯 Auto 确定性虚拟定时器调度器（`timer_now_ms`、`timer_set_clock_ms`、`timer_reset`、`timer_active_count`、`timer_advance_ms`），提取 `upstream/licenses/timer-LICENSE`。
- **Console 日志适配器（[`vendor/logger-console/pac.at`](../../vendor/logger-console/pac.at)、[`console_shared.at`](../../vendor/logger-console/src/console_shared.at)、[`index.at`](../../vendor/logger-console/src/index.at)、[`browser.at`](../../vendor/logger-console/src/browser.at)）**：
  - `console_shared.at`（因 `shared` 为 Auto 保留关键字而命名）：实现 `ConsoleExporter`（`static name = 'logger-console'`、`Config` Schemastery 架构与 `~standard`、`getDefaults`、`render_console_message` 左右对齐/空白/多行缩进/`showTime`/`showDiff`/`colors` 及 `ctx.logger.exporter` 注册）、可注入 `set_console_sink`/`set_console_clock_ms`。
  - `index.at`：扩展 `BaseConsoleExporter`，提供纯 Auto 单行 `inspect_formatter`（支持基本类型、数组、普通对象、环引 `[Circular]` 与 ANSI 着色）供 `%o`/`%O` 消费，并支持可注入 `set_stdout_color_level`（默认非 TTY `0`）。
  - `browser.at`：扩展 `BaseConsoleExporter`，按 `error`/`warn`/`log` 路由 `[T] name` 与展开参数至 `emit_console_call`。提取 `upstream/licenses/logger-console-LICENSE`。
- **验证基建与测试**：更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."031"]` 含 3 条 `logger-console` `scc_peer_sources`）、4 份 TOML 映射与 `[gaps]`、[`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["031"]`）、[`timer-logger-console.ts`](../../tools/dsh/probes/timer-logger-console.ts)、[`timer-logger-console-types.ts`](../../tools/dsh/probes/timer-logger-console-types.ts)、[`timer_logger_console.spec.at`](../../vendor/timer/tests/timer_logger_console.spec.at) 及 [`test_dsh_031_timer_logger_console.py`](../../tests/test_dsh_031_timer_logger_console.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | `scripts/cordis-timer.spec.ts` | **`vitest = 7/7`**（`vitest_total_count=7, vitest_pending_count=0`，0 改写、0 跳过） |
| **双端行为对照（TS RC vs Auto A2R）** | [`timer-logger-console.ts`](../../tools/dsh/probes/timer-logger-console.ts) vs [`timer_logger_console.spec.at`](../../vendor/timer/tests/timer_logger_console.spec.at) | **`compare 031` `auto_cases=4, traces=8, first_diff=null`**（`type_probe=0`、`engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=519873f8e5b96a3f`、`ALL_SPEC_PASS\|4`）；覆盖 `TimerService` mixin/`timeout` 两态与子纤维销毁拒绝、`interval` FIFO 迭代器（`return`/`throw`/`dispose`）/`throttle`/`debounce`、`ConsoleExporter` 渲染对齐/diff/Node `inspect` 及 Browser 方法分流与销毁注销 |
| **来源、单测、变异与跨包消费** | [`test_dsh_031_timer_logger_console.py`](../../tests/test_dsh_031_timer_logger_console.py)、`wt-guard` | `check-source 031` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=11`）；`unittest` **`4/4 OK`**（复审 `562.040s`；含 4 项语义变异负控与 `tsc`/Auto 跨包正反消费，合入 `main` 后再度全跑复验）；零 `use.rs` / 零 `extern "C"`、`CROSS_PKG_IMPORTS_OK`、`wt-guard` `clean` |
| **跨期回归（V-05）** | `010`、`027`、`030`、`011` | `010`、`027`、`030`（`5/5` Vitest + `8` traces）与 `test_dsh_011_verify_contract.py`（`4/4 OK`）全部通过 |

## 提交记录（`plan-031-dev`）

| 提交 | 内容 |
|---|---|
| `93cd066` | `feat(dsh-031): port cordis-plugin-timer and cordis-plugin-logger-console`（首轮独立复审通过 `blocking_findings: 0`） |
| 收尾文档提交 | T-06 独立复审报告（[`031-dsh-timer-logger-console.md`](../reviews/031-dsh-timer-logger-console.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1 SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/031-dsh-timer-logger-console.md`](../plans/archived/031-dsh-timer-logger-console.md) |
