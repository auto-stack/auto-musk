# PLAN-083: `@deepseek-ai/dsh-shell`（抽象 Shell 执行器接缝与退出码解析）

- 状态：实施中
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 整包闭合：`3/3`（`packages/shell/shell/src/{types,render,index}.ts`，`scc_deferred_sources = []`）
- 前置计划：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-065`, `PLAN-082`

## 范围

1. `packages/shell/shell/pac.at`：纯 Auto 包 `dsh_shell`，运行时依赖 `cosmokit`、`schemastery`、`cordis`、`dsh_subprocess`（`dsh-sandbox` 为纯类型引用）。
2. `packages/shell/shell/src/{types,render,index}.at`：`DSH_ENV_PREFIX`、`parse_exit_status`、`ShellExecutor`（`Service('shell')`、`get sandboxMode() { return undefined }`）。
3. `packages/shell/shell/tests/shell.spec.at`、`tools/dsh/probes/shell{,-types}.ts`、`upstream/maps/packages/shell/shell/src/*.toml`、`tests/test_dsh_083_shell.py`（2 负例 + 5 语义变异）。
4. `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `083`（Vitest `7/7`：`render.spec.ts` 4 + `service.spec.ts` 3，Windows 原生运行）。
