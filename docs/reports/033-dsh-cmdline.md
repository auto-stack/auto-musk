# PLAN-033 交付报告 · DSH Cmdline 命令行参数交接与 Stdio 退出生命周期

> 2026-12-18。[归档 Plan](../plans/archived/033-dsh-cmdline.md) · [独立复审](../reviews/033-dsh-cmdline.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-b--启动装配命令行与设置cmdline--app-boot--config-editor--settings) · [符号映射](../../upstream/maps/packages/boot/cmdline/src/index.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `packages/boot/cmdline/src/index.ts`（blob `5e877f89e95b40ed32cbdeef76f351a23335d683`，239 行）
  - `packages/boot/cmdline/package.json`（blob `dd92ad0bb226a2d6fa77a26be6644b5845662c86`）
  - 原测 `packages/boot/cmdline/tests/cmdline.spec.ts`（20 项 Vitest，blob `687a219a2c282da761e4b7705957ff2b46f1e32c`）
- **阶段定位**：**R3-B 首片**，衔接 R3-A 全部 `vendor/` 装配底座（`loader`/`include`/`cordis`/`cosmokit`）并开启 `packages/boot/` 与 `packages/settings/` 主线装配移植。

## 交付范围

- **纯 Auto `packages/boot/cmdline/`（[`pac.at`](../../packages/boot/cmdline/pac.at)、[`src/index.at`](../../packages/boot/cmdline/src/index.at)）**：
  - 全部 12 项符号逐一映射：`CmdlineArgs`、`AppExit`、`AppReady`、`CmdlineHost`、`AppStdin`、`provide_cmdline`（复制并 `freeze()` `args` 快照，条件挂载 `appReady`）、`internals`（可注入单例 `{ stdin, stdout, stderr }` 附 `reset_internals` 与 `set_queue_microtask_hook`/`clear_queue_microtask_hook`）、`exit_on_stdin_end`（`active`/`ended` 守卫、`AppReady.onReady` 提交前等待、`ctx.fiber().effect` 清理解绑、`readableEnded` 微任务调度）、`parse_cmdline`（`{ from: 'user' }`、非 `commander.*` 异常重抛与 `appExit` 路由）、`has_action`（递归检测子命令 `_actionHandler`）、`configure_exit_and_output`（递归覆盖 `exitOverride()` 与动态 `internals.stdout`/`stderr` 输出）与 `is_commander_error`（明确排除 `null`/`undefined`/原始值/`JS_FUNC`，校验 `commander.` 前缀与数值 `exitCode`）。严格零 `use.rs`、零 `extern "C"`，跨包 `use` 仅经 `cosmokit.index.*` 与 `cordis.index.*`。
- **`vendor/loader/src/config_utils.at` 表达式求值器 Proxy/作用域修缮**：
  - 经 `cordis.index.proxy_get` 与 `proxy_has` 更新 `js_prop_read` 与 `parse_primary`（含 `ident == "ctx" && !proxy_has(ctx, "ctx")` 回指作用域自身），对齐上游 `with (ctx) { return eval(expr) }` 与 `interpolate(fiber.ctx, config)`，使 `!!js ctx.demoStartup.port ?? 3080` 正常穿透 Cordis `ContextProxyHandler`。
- **验证基建与测试**：更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."033"]`）、[`upstream/maps/packages/boot/cmdline/src/index.toml`](../../upstream/maps/packages/boot/cmdline/src/index.toml)、[`tools/dsh/verify.py`](../../tools/dsh/verify.py)（注册 `PLAN_SPECS["033"]`）、[`tools/dsh/probes/cmdline.ts`](../../tools/dsh/probes/cmdline.ts)、[`tools/dsh/probes/cmdline-types.ts`](../../tools/dsh/probes/cmdline-types.ts)、[`packages/boot/cmdline/tests/cmdline.spec.at`](../../packages/boot/cmdline/tests/cmdline.spec.at) 与 [`tests/test_dsh_033_cmdline.py`](../../tests/test_dsh_033_cmdline.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | `packages/boot/cmdline/tests/cmdline.spec.ts` | **`vitest = 20/20` passed**（`vitest_total_count=20, vitest_pending_count=0`，0 改写） |
| **双端行为对照（TS RC vs Auto A2R）** | [`cmdline.ts`](../../tools/dsh/probes/cmdline.ts) vs [`cmdline.spec.at`](../../packages/boot/cmdline/tests/cmdline.spec.at) | **`compare 033` `auto_cases=4, traces=8, first_diff=null`**（`type_probe=0`、`engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=6c694bfa623e6d76` / 复审 `840edf8835aa6736`、`ALL_SPEC_PASS\|4`；含真实 `Loader` + `Include` + `!!js ctx.demoStartup.port ?? 3080` 与数组/对象 `inject` 挂载） |
| **来源、单测、变异与跨包消费** | [`test_dsh_033_cmdline.py`](../../tests/test_dsh_033_cmdline.py)、`wt-guard` | `check-source 033` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=12`）；全套 `unittest` **`4/4 OK`**（`838.927s`；含 3 项来源/桶绕过负控、4 项语义变异负控、`tsc` 负控与 `cmdline.index` 跨包消费正反例）；4 文件零 `use.rs`/零 `extern "C"`、`wt-guard` `clean` |
| **跨期回归（V-05）** | `010`、`027`、`028`、`030`、`032`、`011` | `010`（`4` traces）、`027`（`8` traces）、`028`（`11/11` Vitest + `8` traces）、`030`（`5/5` Vitest + `8` traces）、`032`（Win32 `11/11` Vitest + `8` traces）与 `test_dsh_011_verify_contract.py`（`4/4 OK`）全部通过 |

## 提交记录（`plan-033-dev`）

| 提交 | 内容 |
|---|---|
| `22d5a73` | `plan-033: implement @deepseek-ai/dsh-cmdline in pure Auto with dual-side parity and loader proxy eval fix`（首轮独立复审通过 `blocking_findings: 0`） |
| 收尾文档提交 | T-06 独立复审报告（[`033-dsh-cmdline.md`](../reviews/033-dsh-cmdline.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1 SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/033-dsh-cmdline.md`](../plans/archived/033-dsh-cmdline.md) |
