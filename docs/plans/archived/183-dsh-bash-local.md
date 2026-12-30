# PLAN-183: `@deepseek-ai/dsh-bash-local`（**1/1 完整包闭合**）

- **状态**: 已完成（已通过独立复审 `VERDICT: PASS`，0 blocking；合入 `main` 后归档）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **包覆盖范围**: `1/1` **完整包闭合**
  - `packages/shell/bash-local/src/index.ts`（blob `373c73976035daa5327fd60093607a7db11117ff`）→ `packages/shell/bash-local/src/index.at`
- **前置叶节点**: `022`（`schemastery`）、`027`（`cordis`）、`043`（`dsh-timeout`）、`082`（`dsh-subprocess`）、`083`（`dsh-shell`）
- **上游测试**: `packages/shell/bash-local/tests/executor.spec.ts`（`84ce1381`）+ `settings.spec.ts`（`417eb8d1`）

## 目标与契约

1. `ENV_OVERRIDES`（含 `NO_COLOR`/`TERM`/`PAGER`/`GIT_PAGER`）、`assertServiceableBashConfig`（正有限数与 `MAX_TIMER_DELAY_MS` 上界）。
2. `LocalBashExecutor extends ShellExecutor`（`static inject = ["subprocess"]`、`static Config`），`resolve()` 超时钳制与默认策略、`execute()` 经 `["bash", "-c", command]` 调用 `executeArgv()`、输出合并（`[stderr]\n`）、provider 失败一次性注入与 `result()` 拒绝传播、中止/超时首因分类。

## 验收结果

- `check-source 183`: PASS（`symbols=5`, `manifests=397`, `vendor=9`）
- `compare 183`: PASS（`vitest=skip(probe)`、`auto_cases=3`、`traces=6`、`bin_sha256=2f5f85d1fadfbb3b`；上游 `vitest.config.ts` 的 `windowsUnsupportedPackages` 在 `win32` 下排除 `packages/shell/bash-local/tests/**/*.spec.ts`，参照 `PLAN-082` 门控方式设置 `expected_vitest_count=0` / 非 `win32` 为 `36`，并在 Windows 上完整执行 TS-vs-Auto 差分探针与 5/5 变异击杀）
- 回归 `compare 083`（`7/7`）/ `compare 166`（`46/46`）: 均 PASS（因前置提交 `12ae0fd` 统一 `ShellExecutor` `ctor_proto`）
- `tests.test_dsh_183_bash_local`: `4/4 OK`（`1217.589s`，5/5 变异被 `TS vs Auto divergence` 击杀）
- 独立只读复审: `VERDICT: PASS`（0 blocking，[复审报告](../../reviews/183-dsh-bash-local.md)）
- 交付报告: [183-dsh-bash-local.md](../../reports/183-dsh-bash-local.md)
