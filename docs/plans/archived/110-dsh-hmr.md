# PLAN-110: `@deepseek-ai/dsh-hmr` 热更新与配置协调服务（第 2/2 片，整包闭合 5/5，闭合 `packages/boot/` 4/4 与路线 1 6/6）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-hmr` (`packages/boot/hmr`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/index.ts`（5/5 闭合，`scc_deferred_sources = []`）
- 关联基座修复: `vendor/cordis/src/runtime.at` 新增 12 行 `runtime.fibers.values()` 暴露（复用既有 `rt_fibers_values`，`compare 027` 零回归通过）
- 测试文件: `tests/coordination.spec.ts`, `tests/modules.spec.ts`, `tests/package-manifest-dispatch.spec.ts`, `tests/package-reload.spec.ts`, `tests/profile.spec.ts`, `tests/reconciliation.spec.ts`
- 目标包: `packages/boot/hmr` (`dsh_hmr`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `loader`, `timer`, `include`, `group`, `atomic_write`, `native_command`, `home_paths`, `package_manifest`, `official_bundles`, `launch_environment`, `app_boot`, `cmdline`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only）

## 目标与验收

1. 完整镜像 `@deepseek-ai/dsh-hmr` 服务 `Hmr`（`name: "hmr"`, `inject: ["loader", "timer"]`, `Config` 默认值、`--expose-internals` 守卫、`runExclusive` 串行队列与嵌套/处置守卫、`watchConfig` 规范化去重与 `drain_microtasks` 处置、`svc_init` 接线 `externals`/`hostModules`/watcher `change`/`ready`/`error`/`appReady`/profile 配置监听、`dhmr_glob_match_at` 段边界匹配、`dhmr_handle_change_batch`、`analyzeChanges`、`partialReload` 与真实 fiber 替换/回滚、`reconcileProfile` 含 `evictDropped` 安全保护、`dhmr_expire_failed_imports` 与 `dhmr_warn_contained` 错误隔离）。
2. `check-source 027 && compare 027` 零回归；`check-source 110 && compare 110` 全绿（Win32 Vitest `167/167`, `pending=1` 排除项说明见报告, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
3. `tests/test_dsh_110_hmr.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价变异被杀）。
4. 独立只读复审 R1 发现 4 项阻塞缺陷，修复后 R2 `VERDICT: PASS`、`blocking_findings: 0`。
5. 至此 `@deepseek-ai/dsh-hmr`（5/5）、`packages/boot/`（4/4）与路线 1（6/6 包）全部闭合。
