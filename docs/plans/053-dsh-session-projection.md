# PLAN-053 · `@deepseek-ai/dsh-session-projection` 会话投影注册表、驱动引擎与检查点恢复

- **状态**：进行中
- **包名**：`@deepseek-ai/dsh-session-projection`（`2/2` 源文件）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-036`, `PLAN-050`, `PLAN-051`, `PLAN-052`
- **worktree / 分支**：`D:/autostack/.wt/musk-053/auto-musk` / `plan-053-dev`

## 目标源文件

1. `packages/session/session-projection/src/types.ts`（66L，blob `1a558a43b59b6c77caea5de3d944f3315a7b5b8e`）
2. `packages/session/session-projection/src/index.ts`（918L，blob `b4aa95d5df2f1953a903dd37143be02bf06a65c7`）

## 冻结上游规格（Vitest）

- `packages/session/session-projection/tests/registry.spec.ts`（blob `a1f8c7897f6fcd8b7f323212e414e487db6a7b0e`）
- `packages/session/session-projection/tests/registration-reader.spec.ts`
- `packages/session/session-projection/tests/summary.spec.ts`
- `packages/session/session-projection/tests/compatibility.spec.ts`

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 053 --repo D:/github/deepseek-harness` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 053 --repo D:/github/deepseek-harness` 通过（`vitest=81/81`, `vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_053_session_projection.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. 跨期回归（`compare 052`、`compare 051`、`compare 050`、`compare 049`、`compare 027`、`tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与已知边界说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经桶入口 `<pkg>.index.*` 导入。
- `ProjCallable` 严格保持 `<= 2` 字段（`op Str`, `state JsVal`）。
- `PLAN_SPECS["053"].ts_typeprobe_exact_optional = False`：与 `PLAN_SPECS["046"]`–`["052"]` 一致（传递引入 `vendor/cordis` / `vendor/schemastery`）。
- `register()` 返回带 `.then`/`.catch`/`.finally` 与 `[Symbol.toStringTag] = "Promise"` 的可调用 `dispose` 函数，支持现代 `await` 句柄与遗留同步 disposer 兼容行为，并通过 `setImmediate` 风格微任务队列日志化未观察到的遗留拒绝（当 `owner.fiber.state` 仍为 `LOADING`/`ACTIVE`）。
- `summaryKeys()` 返回稳定缓存的 Set-like `JsVal`（仅在键表变更时重建），`Object.is` 语义由纯 Auto `js_same_value` 精确实现，`checkpoint()` 返回深拷贝非冻结 JSON。
