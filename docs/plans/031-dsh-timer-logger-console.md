---
plan_id: PLAN-031
status: in_progress
feature_name: Cordis Timer 定时服务与 Console 日志适配器
author: [Antigravity]
created_at: 2026-12-17
updated_at: 2026-12-17
plan_revision: 1
current_step: 5
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-031 · Cordis Timer 定时服务与 Console 日志适配器

## 0. 变更摘要

R3-A 第四片，前置为 `PLAN-027`（`@deepseek-ai/cordis` 全 9 文件）与 `PLAN-010` / `PLAN-022`。本计划以纯 Auto 原生交付 `@deepseek-ai/cordis-plugin-timer`（`vendor/timer/src/index.ts`）与 `@deepseek-ai/cordis-plugin-logger-console`（`vendor/logger-console/src/{shared,index,browser}.ts`），对接冻结 RC 原测 `scripts/cordis-timer.spec.ts`（7 项 Vitest），为下一收官片 `PLAN-032`（`vendor/include`）及后续 `app-boot`/`cli` 准备定时器混入、异步迭代器销毁与 Node/Browser 双端日志输出能力。

## 1. 目标

- 新增纯 Auto 包 `vendor/timer/`（[`pac.at`](../../vendor/timer/pac.at)、[`src/index.at`](../../vendor/timer/src/index.at)）：完整镜像 `TimerService`（`timeout` 回调/Promise 两态与 `finally(dispose)`、`interval` 回调/异步迭代器 `next`/`return`/`throw`/`[Symbol.asyncIterator]`、`throttle` `noTrailing` 与虚拟时钟调度、`debounce`、废弃别名 `setTimeout`/`setInterval`、`ctx.mixin('timer', ...)` 与 `ctx.fiber` 清理绑定），并内置可控确定性虚拟时钟/定时器队列供纯 Auto 双端同步验证。
- 新增纯 Auto 包 `vendor/logger-console/`（[`pac.at`](../../vendor/logger-console/pac.at)、[`src/console_shared.at`](../../vendor/logger-console/src/console_shared.at)、[`src/index.at`](../../vendor/logger-console/src/index.at)、[`src/browser.at`](../../vendor/logger-console/src/browser.at)）：镜像 `ConsoleExporter`（`static name = 'logger-console'`、`Config` Schemastery 校验含 `~standard`、`getDefaults`、`render` 对齐左/右空白与 ANSI 颜色、`showTime`/`showDiff`、`export`）、Node 版 `index.at`（`o`/`O` 单行 inspect 格式化与可注入 `supports-color` 级别 `0..3`）与 Browser 版 `browser.at`（`error`/`warn`/`log` 直连参数分流），并全重导出 `shared.*`。
- 提取 `upstream/licenses/{timer,logger-console}-LICENSE`，更新 `upstream/dsh.lock`（`[leaves."031"]` + `scc_peer_sources`）、4 份 TOML 符号映射与 `[gaps]`、`tools/dsh/verify.py`（`PLAN_SPECS["031"]`）、双端探针 `tools/dsh/probes/timer-logger-console{,-types}.ts`、`vendor/timer/tests/timer_logger_console.spec.at` 与 `tests/test_dsh_031_timer_logger_console.py`。

## 2. 架构方案

1. **纯 Auto 与零外部运行时边界**：保持零 `use.rs`、零 `extern "C"`，跨包 `use` 仅经 `<pkg>.index.*`（含 `logger_console.shared`/`index`/`browser` 同包重导出）。由于纯 Auto 运行时无 Node `setTimeout`/`node:util` `inspect`/`supports-color`/`console`，相关宿主能力以纯 Auto 确定性虚拟调度器、可注入 sink/clock/color-level 测试钩子及单行 JS 对象格式化器精确镜像，并在 4 份 TOML `[gaps]` 如实登记。
2. **上下文归属对齐**：`TimerService` 通过 `ctx.mixin('timer', ...)` + `Service` `tracker` 注册，所有方法运行时从 `this.ctx` 解析调用方 `Context` 并在其 `fiber.effect` 上挂载清理回调，保证子上下文撤销时只释放子作用域定时器而不误伤根作用域。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与固定 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树 `D:/autostack/.wt/musk-031/auto-musk`（分支 `plan-031-dev`），零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md) · 冻结源码 `9c2670d3bce5275e0d1610272958121af87787bb`：
- `vendor/timer/src/index.ts`（blob `8d133e5c7ffab583e4612d51217d203b7913de72`）
- `vendor/logger-console/src/shared.ts`（blob `942bc54746bdbc8e88cc45eb8519cafa73445085`）
- `vendor/logger-console/src/index.ts`（blob `3ed272a9eca45f1f50b1b571c1e202b24eeec0cc`）
- `vendor/logger-console/src/browser.ts`（blob `e77ec3c3fb1417c2c59414af1b5c640c663657a6`）
- `scripts/cordis-timer.spec.ts`（7 项 Vitest，blob `f2eb2583524e1f0c306561888a42f83db8dc5dcd`）

## 5. 详细设计

- 更新：`docs/roadmaps/native-harness.md`、`upstream/dsh.lock`（`[leaves."031"]`）、`tools/dsh/verify.py`（`PLAN_SPECS["031"]`）。
- 新增：`docs/plans/031-dsh-timer-logger-console.md`、`upstream/licenses/{timer,logger-console}-LICENSE`、`vendor/timer/{pac.at,src/index.at,tests/timer_logger_console.spec.at}`、`vendor/logger-console/{pac.at,src/{console_shared,index,browser}.at}`、`upstream/maps/vendor/timer/src/index.toml`、`upstream/maps/vendor/logger-console/src/{shared,index,browser}.toml`、`tools/dsh/probes/timer-logger-console{,-types}.ts`、`tests/test_dsh_031_timer_logger_console.py`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-031` 4 文件映射与双端轨迹、7/7 Vitest、变异负控与回归结果，并更新路线状态为已完成。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 031 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 031 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_031_timer_logger_console.py
```

- V-01 `TimerService` 基础与 `timeout`：`ctx.timer`/`ctx.mixin` 绑定、回调/Promise 两态、`dispose()` 提前清理、子上下文 `ctx.fiber.dispose()` 触发 Promise 拒绝 `"Context has been disposed"`。
- V-02 `interval`、`throttle`、`debounce`：`interval` FIFO 有序 tick 解析、`return`/`throw`/`dispose` 对已挂起与后续 `next()` 的结算与清理、`throttle`（`noTrailing=false/true` 与 `dispose()`）、`debounce`（合批防抖与销毁惰性）及废弃别名 `setTimeout`/`setInterval`。
- V-03 `ConsoleExporter`（`shared` + Node `index`）：`static name`/`Config` 默认值（`showTime`/`showDiff`）、`render` 左右对齐宽度/边距、`showTime` + `showDiff` 换行缩进、ANSI 着色、`o`/`O` 单行 `inspect` 与自动注册/撤销 `ctx.logger.exporter`。
- V-04 `ConsoleExporter`（`browser`）+ `tsc`/Auto 正反跨包消费与 4 项语义变异负控（含 `[Symbol.asyncIterator]` 与 `error`/`warn`/`info` 方法路由）。
- V-05 回归：`check-source` + `compare`（`010`/`027`/`030`）与 `tests/test_dsh_011_verify_contract.py`。

## 7. 验收标准

- AC-01 纯 Auto（零 `use.rs`/零 `extern "C"`/全经桶或同包入口导入），`check-source 031` 通过。
- AC-02 `compare 031` 跑通 RC `cordis-timer.spec.ts` `7/7` + 双端 4 案 8 步轨迹全同（`first_diff=None`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS|4`）。
- AC-03 `tests/test_dsh_031_timer_logger_console.py` 4/4 与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、归档、`--ff-only` 合入清理与主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-031` worktree、提取 `timer`/`logger-console` LICENSE、编写 `docs/plans/031-dsh-timer-logger-console.md` 并更新路线状态
- [x] **T-02**: 实现纯 Auto `vendor/timer/` 与 `vendor/logger-console/`（`console_shared`/`index`/`browser`）
- [x] **T-03**: 扩展 `upstream/dsh.lock` 与 `tools/dsh/verify.py`，编写 4 份 TOML 映射、双端探针、`timer_logger_console.spec.at` 与 `test_dsh_031_timer_logger_console.py`
- [x] **T-04**: 运行 `check-source 031`、`compare 031`（`7/7` Vitest + `8` traces）与全套单测修复至全绿
- [x] **T-05**: 运行 V-05 回归、`wt-guard` 与纯净性检查，提交 `plan-031-dev` 基线
- [ ] **T-06**: 执行独立复审并产出 `docs/reviews/031-dsh-timer-logger-console.md`（`blocking_findings: 0`）
- [ ] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验
