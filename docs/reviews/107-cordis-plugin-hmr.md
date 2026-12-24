# PLAN-107 独立复审 · `@deepseek-ai/cordis-plugin-hmr`（整包闭合 2/2）

- **复审轮次**: R1（只读）
- **被审提交**: `8b57905cb9a186ce15b7bcdca84c655af68539d8` (`8b57905`)
- **分支 / 工作树**: `plan-107-dev` / `D:/autostack/.wt/musk-107/auto-musk`
- **复审子代理**: `de3915a4-de2d-4d3f-bbff-8c11c996a1e1`
- **结论**: `VERDICT: PASS`
- **阻塞问题**: `blocking_findings: 0`
- **非阻塞问题**: `non_blocking_findings: 7`

## 核查要点

1. 12 个提交文件 LF-only、纯净度零违规、跨包全桶导出、`scc_deferred_sources = []`、`hmr-LICENSE` 与上游 `1071` 字节完全一致。
2. 上游 blob 全部匹配 `9c2670d3`；`error.toml` 为 peer map 并省略 `[[tests]]`；`case_3` 与 `case_4` 双端均真实调用 `partialReload()` 与回滚（无硬编码布尔）。
3. 独立复跑 `check-source 107` PASS；收据 `auto-musk-dsh-107-8y87ffjn\compare-receipt.json` 全项 exit `0`、`vitest=1/1`、`pending=0`、`type_probe=0`、`traces=8`、`first_diff=null`、`a2r`、`legacy_dispatches=0`、`binary_sha256=002c1b72eaa4f3c8...`。

## 非阻塞问题

1. `case_3` step 1 未直接断言 `analyzeChanges()` 的 `accepted`/`declined`，step 2 固定输出 `runtime_fibers: 1`（`partialReload()` 本身已真实执行 `analyzeChanges()`）。
2. `case_2` 未额外发射 external 文件变更断言 `loader.exit()`。
3. `include.refresh()` 同步抛出未包 `try/catch`（异步 reject 已由 `.then(..., warn_inc_err)` 捕获）。
4. `partialReload` 清空 CJS 缓存采用赋 `undefined`、`'hmr/reload'` 载荷为数组、调用 `loadCache` 方法而非 `Map.prototype.*`。
5. 回滚阶段重注册 `old_p` 抛错被忽略而未 `warn`。
6. `error.at` 未配置读文件 hook 时走 `ENOENT` 分支且无 ANSI 高亮，探针未覆盖 `error.location` 分支。
7. `hmr_load_deps_walk` 仅处理同步数组 `job.linked`，`hmr_init_impl` 省略启动 `watching` info 日志。
