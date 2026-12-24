# PLAN-107: `@deepseek-ai/cordis-plugin-hmr` 热模块替换服务（整包闭合 2/2，闭合 `vendor/` 9/9）

- 状态: 已完成
- 上游包: `@deepseek-ai/cordis-plugin-hmr` (`vendor/hmr`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/index.ts`, `src/error.ts`（2/2 闭合，`scc_deferred_sources = []`）
- 测试文件: `scripts/cordis-vendor-hmr-include.spec.ts`
- 目标包: `vendor/hmr` (`hmr`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `loader`, `timer`, `include`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；`chokidar`/`node:fs`/`@babel/code-frame` 经纯 Auto host hooks 与 `code_frame_columns` 实现）

## 目标与验收

1. 逐字镜像 `handleError`（含 `is_build_failure` 与 `code_frame_columns`）、`Hmr.Config`（含 Standard Schema `~standard` 及默认值）、`Hmr`（`Service` `"hmr"`、`--expose-internals` 守卫、`[Service.init]` 路由含拒绝 `Include.refresh()` 告警、`hmr/change`、`loader.exit()`、`analyzeChanges`、`partialReload` 含 ESM `loadCache` + CJS cache 备份/清空/回滚与 `BuildFailure`/抛错双路径回滚）。
2. `check-source 107` 与 `compare 107` 全绿（Vitest `1/1`, `pending=0`, `type_probe=0`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
3. `tests/test_dsh_107_hmr.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价变异被杀）。
4. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
