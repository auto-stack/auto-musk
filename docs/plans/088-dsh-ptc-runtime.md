# PLAN-088: `@deepseek-ai/dsh-ptc-runtime`（PTC 执行能力抽象接缝与跨语言保留名集合）

- 状态：实施中
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 整包闭合：`2/2`（`packages/ptc-runtime/ptc-runtime/src/{types,index}.ts`，`scc_deferred_sources = []`）
- 前置计划：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-065`

## 范围

1. `packages/ptc-runtime/ptc-runtime/pac.at`：纯 Auto 包 `dsh_ptc_runtime`，运行时依赖 `cosmokit`、`schemastery`、`cordis`（`dsh-sandbox` 为上游纯类型引用）。
2. `packages/ptc-runtime/ptc-runtime/src/{types,index}.at`：`RESERVED_BINDING_GLOBALS`（5）、`RESERVED_ERROR_MEMBERS`（6）、`DUNDER_MEMBER`（`is_dunder_member`）、`PORTABLE_RESERVED_WORDS`（71）、`PtcRuntime`（`Service('ptcRuntime')` 与默认只读访问器 + `release`）。
3. `packages/ptc-runtime/ptc-runtime/tests/ptc_runtime.spec.at`、`tools/dsh/probes/ptc-runtime{,-types}.ts`、`upstream/maps/packages/ptc-runtime/ptc-runtime/src/{types,index}.toml`、`tests/test_dsh_088_ptc_runtime.py`（2 负例 + 5 语义变异）。
4. `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `088`（Vitest `9/9`）。
