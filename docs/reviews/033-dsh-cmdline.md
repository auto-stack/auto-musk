---
plan: PLAN-033
plan_id: PLAN-033
plan_revision: 1
stage: review
task_id: T-06
commit: 22d5a739566a40e1ba99fe24e1a3f1d6367e9f77
reviewed_commit: 22d5a739566a40e1ba99fe24e1a3f1d6367e9f77
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 1
reviewer: Independent Reviewer
reviewed_at: 2026-12-18
---

# PLAN-033 独立复审报告 · DSH Cmdline 命令行参数交接与 Stdio 退出生命周期

> **复审结论**：**`outcome: pass`**（首轮即通过于提交 `22d5a739566a40e1ba99fe24e1a3f1d6367e9f77`，`blocking_findings: 0`，`non_blocking_findings: 1`）。

- **Plan**：[033-dsh-cmdline.md](../plans/archived/033-dsh-cmdline.md)
- **Worktree**：`D:/autostack/.wt/musk-033/auto-musk`（分支 `plan-033-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`：`packages/boot/cmdline/src/index.ts` blob `5e877f89e95b40ed32cbdeef76f351a23335d683`、上游 Vitest `packages/boot/cmdline/tests/cmdline.spec.ts` blob `687a219a2c282da761e4b7705957ff2b46f1e32c`）

---

## 1. 审核要点与上游逐行核对

1. **`packages/boot/cmdline/pac.at` 与 `src/index.at`**：
   - 全 12 项符号完整对应：`CmdlineArgs`、`AppExit`、`AppReady`、`CmdlineHost`、`AppStdin`、`provide_cmdline`、`internals`、`exit_on_stdin_end`、`parse_cmdline`、`has_action`、`configure_exit_and_output`、`is_commander_error`。
   - `provide_cmdline`：拷贝 `host.args` 为独立 `JsVal` 数组并 `freeze()`，依次在 `ctx.reflect` 上注册 `cmdlineArgs`、`appExit`，并仅在 `host.ready` 非 `JS_UNDEFINED` 时注册 `appReady`。
   - `exit_on_stdin_end`：通过 `ctx.reflect().get(..., false)` 非抛错读取 `appExit`/`appReady`，任一缺失即抛错；读取 `internals().stdin`、绑定 `active`/`ended` 状态防护与 `ready.onReady(() => exit(0))`，在 `ctx.fiber().effect(...)` 清理时设 `active = false`、取消 pending 监听并调用 `stdin.off('end', onEnd)`；当 `stdin.readableEnded` 为真时排队微任务（支持 `set_queue_microtask_hook`）。
   - `parse_cmdline` / `has_action` / `configure_exit_and_output` / `is_commander_error`：验证 `cmdlineArgs`/`appExit` 与递归 `_actionHandler`（`tag() == JS_FUNC`），为根命令及全部子命令递归安装 `.exitOverride()` 与动态读取 `internals().stdout`/`stderr` 的 `.configureOutput()`，以 `{ from: 'user' }` 调用 `.parse()`；捕获异常后用 `t != JS_OBJECT && t != JS_ARRAY`（排除 `null`/`undefined`/原始值/函数）、`code.startsWith('commander.')` 与 `exitCode.is_number()` 判别控制流错误并转交 `exit(exitCode)`，否则用 `throw_js_val` 原样重抛。
2. **`vendor/loader/src/config_utils.at` 共享求值器修复**：
   - 对照上游 `vendor/loader/src/config/utils.ts`（`with (ctx) { return eval(expr) }`）与 `vendor/loader/src/index.ts`（`interpolate(fiber.ctx, config)`）：在 `js_prop_read` 与 `parse_primary` 接入 `cordis.index.proxy_get` / `proxy_has`，并处理 `ident == "ctx" && !proxy_has(ctx, "ctx")` 回指 `ctx` 作用域本身，使 `!!js ctx.demoStartup.port ?? 3080` 能穿透 Cordis `ContextProxyHandler` 读取服务并保持 `PLAN-028` 11/11 Vitest 与 8 traces 全同。
3. **验证清单与契约**：
   - `upstream/dsh.lock`（`[leaves."033"]`）、`upstream/maps/packages/boot/cmdline/src/index.toml`（12 符号 + 4 测例 + `[gaps]`）、`tools/dsh/verify.py`（`PLAN_SPECS["033"]`）、双端探针 `tools/dsh/probes/cmdline{,-types}.ts`、`packages/boot/cmdline/tests/cmdline.spec.at` 与 `tests/test_dsh_033_cmdline.py` 齐全且包含真实负控与语义变异检查。

---

## 2. 纯 Auto、桶边界与独立复验输出

1. **禁止项扫描**：`packages/boot/cmdline` 与 `vendor/loader/src/config_utils.at` 中 `use.rs` / `extern "C"` 为 **0 匹配**。
2. **跨包桶边界**：`packages/boot/cmdline/src/index.at` lines 9–21 与 `vendor/loader/src/config_utils.at` 跨包 `use` 仅经 `cosmokit.index.*` 与 `cordis.index.*`。
3. **`wt-guard`**：`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-033/auto-musk` 输出 `clean`。
4. **独立复审机在 `22d5a73` 实测**：
   - `python -B tools/dsh/verify.py check-source 033 --repo D:/github/deepseek-harness` -> `PASS`（`commit=9c2670d3bce5275e0d1610272958121af87787bb manifests=397 vendor=9 symbols=12`）
   - `python -B tools/dsh/verify.py compare 033 --repo D:/github/deepseek-harness` -> `PASS`（`vitest=20/20`, `vitest_pending_count=0`, `vitest_total_count=20`, `exits.type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`, `a2r_dispatches=1`, `bin_sha256=840edf8835aa6736`）
   - `python -B tools/dsh/verify.py compare 028 --repo D:/github/deepseek-harness` -> `PASS`（`vitest=11/11`, `exits.type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`, `a2r_dispatches=1`, `bin_sha256=a95c1f80b05ab7b9`）
   - `python -B -m unittest tests.test_dsh_033_cmdline.Plan033CmdlineTest.test_01_check_source_and_purity tests.test_dsh_033_cmdline.Plan033CmdlineTest.test_04_typeprobe_and_cross_pkg_controls -v` -> `Ran 2 tests in 103.248s — OK`

---

## 3. 遗留非阻塞项（`1`）

1. **`[NB-01]` 计划前置元数据与清单更新**：基线提交 `22d5a73` 中 `docs/plans/033-dsh-cmdline.md` 的 `status`/`current_step` 与 `T-02`–`T-07` 清单将在本收尾 `T-07` 阶段更新并归档至 `docs/plans/archived/033-dsh-cmdline.md`。
