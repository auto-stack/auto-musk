# PLAN-109: `@deepseek-ai/dsh-hmr` 辅助模块（第 1/2 片，4/5）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-hmr` (`packages/boot/hmr`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/error.ts`, `src/module-files.ts`, `src/package-manifest.ts`, `src/watch-config.ts`（4/5；`src/index.ts` 推迟至 `PLAN-110`）
- 测试文件: `tests/watch-config.spec.ts`, `tests/error.spec.ts`, `tests/module-files.spec.ts`, `tests/package-manifest.spec.ts`
- 目标包: `packages/boot/hmr` (`dsh_hmr`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `loader`, `timer`, `include`, `app_boot`, `cmdline`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only）

## 目标与验收

1. 逐字镜像 4 个辅助模块：
   - `error.ts` (`handleError`, `isBuildFailure`, `codeFrameColumns`)：严格拒收非字符串 `text` 与缺省位置、处理 `ENOENT`。
   - `module-files.ts` (`ModuleFiles`)：`TIMESTAMP_RESOLUTION_MS = 2000`、`now()`、`compare()`、`observe()`、`refresh()`（供 `PLAN-110` `index.ts:747` 调用）。
   - `package-manifest.ts` (`PackageManifests`)：BOM 剥离、UTF-8 标量索引与 `pm_preprocess_json_surrogates` 代理对/孤立代理项预扫描、`exports`/`imports` 归一化与序列化、`node_modules` 边界与 `is_in_invalidated_dir`。
   - `watch-config.ts` (`watchConfig`)：`findWatchRoot`、重复注册守卫、`on_error` 处置后忽略、`dispose` 重挂 `'error'` 监听与释放路径、拒绝 Promise 刷新失败通过 `promise_reason(r)` 正确告警。
2. `check-source 109` 与 `compare 109` 全绿（Win32 Vitest `68/68` + `pending=1` 排除项说明见报告；`type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
3. `tests/test_dsh_109_hmr_helpers.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价变异被杀）。
4. 独立只读复审 R1 发现 2 项阻塞缺陷（`wc_gp(r, "reason")` 与缺失 `ModuleFiles.refresh`），修复后 R2 `VERDICT: PASS`、`blocking_findings: 0`。
