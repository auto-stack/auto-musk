# PLAN-086: `@deepseek-ai/dsh-output-retention`（有界输出保留原语与 UTF-8/代理对截断）

- 状态：已完成
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 整包闭合：`1/1`（`packages/util/output-retention/src/index.ts`，`scc_deferred_sources = []`）
- 前置计划：`PLAN-010`, `PLAN-022`, `PLAN-027`

## 范围

1. `packages/util/output-retention/pac.at`：纯 Auto 叶包 `dsh_output_retention`（零上游运行时依赖）。
2. `packages/util/output-retention/src/index.at`：`ItemRetainer`、`TextRetainer`（`head` / `tail` / `headTail` + UTF-8 边界修剪 + 相邻无截断保码点）、`describe_omitted`、`format_retention_notice`、`truncate_without_splitting_surrogate_pair`。
3. `packages/util/output-retention/tests/output_retention.spec.at`、`tools/dsh/probes/output-retention{,-types}.ts`、`upstream/maps/packages/util/output-retention/src/index.toml`、`tests/test_dsh_086_output_retention.py`（2 负例 + 5 语义变异）。
4. `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `086`（Vitest `40/40`）。
