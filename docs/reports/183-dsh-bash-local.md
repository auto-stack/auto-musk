# 交付报告 — PLAN-183 (`@deepseek-ai/dsh-bash-local`，1/1 完整包闭合)

- **状态**: 已完成（已通过独立只读复审 `VERDICT: PASS`，0 blocking）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **包覆盖范围**: `1/1` **完整包闭合**（纯 Auto，零 `.rs`）
  - `packages/shell/bash-local/src/index.ts`（`373c73976035daa5327fd60093607a7db11117ff`）→ `packages/shell/bash-local/src/index.at`
- **前置叶节点**: `022`（`schemastery`）、`027`（`cordis`）、`043`（`dsh-timeout`）、`082`（`dsh-subprocess`）、`083`（`dsh-shell`）
- **分支提交**: `12ae0fd`（统一 `ShellExecutor` `ctor_proto` 修复 `instanceof ShellExecutor`）、`4f2817b`（`PLAN-183` 整包实现）

## 交付内容

1. **前置修复 (`12ae0fd`)**: 统一 `packages/shell/shell/src/index.at` 的 `js_shell_executor_proto()` 返回 `Service.define_subclass` 生成的 `ctor_proto`，确保 `LocalBashExecutor` 与 `PwshLocalExecutor` 均正确满足 `instanceof ShellExecutor`。
2. **`packages/shell/bash-local/src/index.at`**: 对齐 `ENV_OVERRIDES`（含 `TERM: "dumb"`）、`Config` schema、`assertServiceableBashConfig`、`resolve()`、`spawnSpec()`（`ENV_OVERRIDES < env < dshEnv`）、`execute()`（`["bash", "-c", command]`）、`executeArgv()`、输出合并、provider 失败单次注入与拒绝传播、`kill()` 幂等及 `result()` 缓存。
3. **平台门控与缝隙披露**: 参照 `PLAN-082` 对齐上游 `vitest.config.ts` 的 `windowsUnsupportedPackages`，在 `win32` 下跳过 Vitest（非 `win32` 为 `36` 项：`executor.spec.ts` 35 + `settings.spec.ts` 1），在 Windows 上完整执行 TS-vs-Auto 差分探针与 5/5 变异击杀；`index.toml` `[gaps]` 如实披露 `default_cwd` 回退为 `"."`。

## 验证结果

- `check-source 183`: `PASS`（`symbols=5`, `manifests=397`, `vendor=9`）
- `compare 183`: `PASS`（`vitest=skip(probe)`、`auto_cases=3`、`traces=6`、`bin_sha256=2f5f85d1fadfbb3b`）
- 回归 `compare 083`: `PASS`（`vitest=7/7`、`auto_cases=4`、`traces=8`、`bin_sha256=ca14ccf7b9c90b42`）
- 回归 `compare 166`: `PASS`（`vitest=46/46`、`auto_cases=3`、`traces=6`、`bin_sha256=d85d0e088cfa1e7e`）
- `tests.test_dsh_183_bash_local`: `4/4 OK`（`1217.589s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）
- 独立复审: `VERDICT: PASS`（0 blocking，[复审报告](../reviews/183-dsh-bash-local.md)）
