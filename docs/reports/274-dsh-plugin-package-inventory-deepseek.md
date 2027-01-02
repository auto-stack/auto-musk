# PLAN-274 交付报告：`@deepseek-ai/dsh-plugin-package-inventory-deepseek`

- **状态**: 已完成（整包闭合 2/2）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **开发分支提交**: `0900671`（实现）、`91bf06f`（复审修复）

## 交付范围
纯 Auto 移植 `@deepseek-ai/dsh-plugin-package-inventory-deepseek` 全部 2 个源码模块（零 Rust/FFI）：
- `packages/llm/plugin-package-inventory-deepseek/src/types.at`（`EXTENSION_KEY`、`INVENTORY_VERSION`、`make_package_identity`、`make_inventory_extension`）
- `packages/llm/plugin-package-inventory-deepseek/src/index.at`（`PLUGIN_NAME`、`inject_services`、`config_schema`、`bare_package_name`、`compare_wire_text`、`ppi_identity_from_manifest`、`ppi_active_entries`、`ppi_resolve_entry`、`ppi_sort_identities`、`apply_plugin` 与幂等 `dispose`）

## 验证结果
- `check-source 274`: PASS（`manifests=397 vendor=9 symbols=6`）
- `compare 274`: PASS（`vitest=48/48 auto_cases=3 traces=3 bin_sha256=317923abbd7129f1`）
- `unittest tests.test_dsh_274_plugin_package_inventory_deepseek`: **`Ran 4 tests in 914.570s — OK`**（5/5 变异严格击杀）
- 独立复审: Round-2 **`VERDICT: PASS`（0 阻塞项）**。

## 已知差距（详见 `types.toml` / `index.toml` `[gaps]`）
- `node:fs`/`node:module` 解析经 `host { resolvePackage, nearestManifest, readFileSync }` seam 注入，锚点顺序 `bareBaseUrl → treeBase → hostBaseUrl`（省略 `import.meta.url`），`ctx.baseUrl` 缺失时回退 `'file:///host/'`。
- 手动幂等 `dispose()` 替代 Cordis fiber 销毁；`types.ts` 纯接口映射为运行时对象构造器。
