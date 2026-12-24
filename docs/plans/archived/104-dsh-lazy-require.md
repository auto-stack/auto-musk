# PLAN-104: `@deepseek-ai/dsh-lazy-require` 惰性 `require` 成功缓存工具（整包闭合 1/1）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-lazy-require` (`packages/util/lazy-require`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/index.ts`（1/1 闭合，`scc_deferred_sources = []`）
- 测试文件: `tests/index.spec.ts`
- 目标包: `packages/util/lazy-require` (`dsh_lazy_require`)
- 运行时依赖: `cosmokit`, `cordis`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；`node:module` `createRequire` 经可注入宿主接缝抽象并记录于 `index.toml` `[gaps]`）

## 目标与验收

1. 逐字镜像 `createLazyRequire`：急切 `createRequire(parentURL)` 校验（支持 `file://` URL 字符串、含 `href` 的 URL 对象与绝对路径）、相对 `./`/`../` 解析、仅成功后设置 `loaded` 标记缓存（含 falsy 值 `0`）、失败不缓存并支持重试。
2. `check-source 104` 与 `compare 104` 全绿（Vitest `2/2`, `pending=0`, `type_probe=0`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
3. `tests/test_dsh_104_lazy_require.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价变异被杀）。
4. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
