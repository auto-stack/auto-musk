---
plan_id: PLAN-033
status: done
feature_name: DSH Cmdline 命令行参数交接与 Stdio 退出生命周期
author: [Antigravity]
created_at: 2026-12-18
updated_at: 2026-12-18
plan_revision: 1
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-033 · DSH Cmdline 命令行参数交接与 Stdio 退出生命周期

## 0. 变更摘要

R3-B 首片，前置为 `PLAN-010`、`PLAN-027`、`PLAN-030`、`PLAN-032`。本计划以纯 Auto 原生交付 `@deepseek-ai/dsh-cmdline`（`packages/boot/cmdline/src/index.ts`，blob `5e877f89e95b40ed32cbdeef76f351a23335d683`），对接冻结 RC 原测 `packages/boot/cmdline/tests/cmdline.spec.ts`（20 项 Vitest）及基于真实 `Loader` + `Include` 装配树的 4 案 8 步双端轨迹对照。

## 1. 目标

- 新增纯 Auto 包 `packages/boot/cmdline/`（`pac.at`、`src/index.at`）：
  - 完整镜像 `CmdlineArgs`、`AppExit`、`AppReady`、`CmdlineHost`、`AppStdin` 结构契约。
  - `provide_cmdline(ctx, host)`：深拷贝并 `freeze()` `host.args`，挂载 `cmdlineArgs`、`appExit` 与可选 `appReady` 到 `ctx.reflect`。
  - `internals` / `reset_internals`：提供可注入的纯 Auto `stdin`/`stdout`/`stderr` 流对象与微任务测试钩子。
  - `exit_on_stdin_end(ctx, label)`：校验 `appExit`/`appReady`、订阅 `stdin.once('end', onEnd)`、按 `AppReady.onReady` 承诺后触发 `exit(0)`、处理启动前已结束的 `stdin.readableEnded`（排队微任务并在销毁时取消）与 `ctx.fiber().effect` 清理解绑。
  - `parse_cmdline(ctx, program)` + `has_action` + `configure_exit_and_output` + `is_commander_error`：校验前置服务与递归子命令 `_actionHandler`、为根及所有子命令配置 `exitOverride()` 与动态 `internals.stdout`/`stderr` 输出路由、以 `{ from: 'user' }` 解析参数，并在捕获异常时结构化判别 `commander.*` 控制流错误（非函数/非 null 对象且 `code.startsWith('commander.')`、`typeof exitCode === 'number'`）转交 `exit(exitCode)`，否则原样重抛。
- 更新 `upstream/dsh.lock`（`[leaves."033"]`）、`docs/roadmaps/native-harness.md`（新增 R3-B 节）、新增符号映射 `upstream/maps/packages/boot/cmdline/src/index.toml`、在 `tools/dsh/verify.py` 注册 `PLAN_SPECS["033"]`、编写双端探针 `tools/dsh/probes/cmdline{,-types}.ts`、`packages/boot/cmdline/tests/cmdline.spec.at` 与 `tests/test_dsh_033_cmdline.py`。

## 2. 架构方案

1. **纯 Auto 与零外部运行时边界**：保持零 `use.rs`、零 `extern "C"`，跨包 `use` 仅经 `cosmokit.index.*` 与 `cordis.index.*`。`is_commander_error` 显式判别 `tag == JS_OBJECT || tag == JS_ARRAY`（避开 `cordis.utils.is_object` 将 `JS_FUNC` 视为 true 的差异），对齐 JS `typeof error === 'object' && error !== null`。
2. **结构化 Commander 接口与真实装配验收**：由于纯 Auto 无 npm `commander` 运行时和 `node:stream`，`parse_cmdline` 按与上游完全相同的结构属性（`name()`、`_actionHandler`、`commands`、`exitOverride()`、`configureOutput()`、`parse(args, { from: 'user' })`、`CommanderError.{code, exitCode}`）操作命令树，并在 `cmdline.spec.at` 中挂载真实 `Loader` + `Include` + `!!js ctx.demoStartup.port ?? 3080` 验证跨包依赖注入与延迟配置解析；对应运行时差异诚实记录在 `index.toml` `[gaps]`。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与冻结 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树 `D:/autostack/.wt/musk-033/auto-musk`（分支 `plan-033-dev`），零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md) · 冻结源码 `9c2670d3bce5275e0d1610272958121af87787bb`：
- `packages/boot/cmdline/src/index.ts`（blob `5e877f89e95b40ed32cbdeef76f351a23335d683`）
- `packages/boot/cmdline/package.json`（blob `dd92ad0bb226a2d6fa77a26be6644b5845662c86`）
- `packages/boot/cmdline/tests/cmdline.spec.ts`（blob `687a219a2c282da761e4b7705957ff2b46f1e32c`，20 项 Vitest）

## 5. 详细设计

- 更新：`docs/roadmaps/native-harness.md`、`upstream/dsh.lock`（`[leaves."033"]`）、`tools/dsh/verify.py`（`PLAN_SPECS["033"]`）。
- 新增：`docs/plans/033-dsh-cmdline.md`、`packages/boot/cmdline/{pac.at,src/index.at,tests/cmdline.spec.at}`、`upstream/maps/packages/boot/cmdline/src/index.toml`、`tools/dsh/probes/cmdline{,-types}.ts`、`tests/test_dsh_033_cmdline.py`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-033` 映射、双端轨迹、20/20 Vitest、变异负控与回归结果。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 033 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 033 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_033_cmdline.py
```

- V-01 真实 `Loader` + `Include` 装配启动：数组/对象两种 `inject` 形式解析 `!!js ctx.demoStartup.port ?? 3080`（带与不带 `--port`）、`--help` 退出码 `0` 与动作拒绝 `--port abc` 退出码 `1` 均阻止下游启动。
- V-02 `provideCmdline` 快照冻结与防篡改、多解析器复用、缺少 `cmdlineArgs`/`appExit` 报错、无动作拒绝与子命令动作及退出/输出路由继承。
- V-03 错误重抛（非 commander `Error`、原始字符串）、结构化 `CommanderError` 鸭子类型边界（排除 `null`/函数/缺前缀/非数字 `exitCode`，接纳跨领域 `{code:'commander.*', exitCode}`）、动作不检视或持有服务。
- V-04 `exitOnStdinEnd` EOF、dispose 解绑、已结束 `readableEnded` 微任务调度及取消、未消费 protocol 缓冲、等待 `AppReady` 提交、缺少 `appExit`/`appReady` 快速失败，以及 `tsc`/Auto 跨包正反控 + 4 项语义变异负控。
- V-05 回归：`check-source` + `compare`（`010`/`027`/`030`/`032`）与 `tests/test_dsh_011_verify_contract.py`。

## 7. 验收标准

- AC-01 纯 Auto（零 `use.rs`/零 `extern "C"`/全经桶入口导入），`check-source 033` 通过。
- AC-02 `compare 033` 跑通 RC `cmdline.spec.ts` `20/20` 与双端 4 案 8 步轨迹全同（`first_diff=None`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS|4`）。
- AC-03 `tests/test_dsh_033_cmdline.py` 4/4 与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、Roadmap 收尾、归档、`--ff-only` 合入清理与主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-033` worktree、编写 `docs/plans/033-dsh-cmdline.md` 并更新路线新增 R3-B 表
- [x] **T-02**: 实现纯 Auto `packages/boot/cmdline/`（`pac.at`、`src/index.at`）并修缮 `vendor/loader/src/config_utils.at` Proxy 作用域求值
- [x] **T-03**: 扩展 `upstream/dsh.lock` 与 `tools/dsh/verify.py`，编写 TOML 映射、双端探针、`cmdline.spec.at` 与 `test_dsh_033_cmdline.py`
- [x] **T-04**: 运行 `check-source 033`、`compare 033`（`20/20` Vitest + `8` traces）与全套单测修复至全绿（`4/4 OK`）
- [x] **T-05**: 运行 V-05 回归（`010`/`027`/`028`/`030`/`032`/`011` 全绿）、`wt-guard` 与纯净性检查，提交 `plan-033-dev` 基线（`22d5a73`）
- [x] **T-06**: 执行独立复审并产出 `docs/reviews/033-dsh-cmdline.md`（`VERDICT: PASS`，`blocking_findings: 0`）
- [x] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验
