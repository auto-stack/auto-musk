# PLAN-171 交付报告：`@deepseek-ai/dsh-tool-fs-search` Core (Slice 1/2)

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-fs-search` (`packages/fs/tool-fs-search`, Slice 1/2: 3/6 文件, 618L)
- **Review Verdict**: `PASS`（0 阻塞问题，见 [171-dsh-tool-fs-search-core.md](../reviews/171-dsh-tool-fs-search-core.md)）

## 交付内容
- `packages/fs/tool-fs-search/src/direct_call.at`（镜像 `direct-call.ts`，28L）
- `packages/fs/tool-fs-search/src/search_core.at`（镜像 `search-core.ts`，385L）
- `packages/fs/tool-fs-search/src/presentation.at`（镜像 `presentation.ts`，205L）
- `packages/fs/tool-fs-search/pac.at`、`packages/fs/tool-fs-search/tests/dsh_tool_fs_search_core.spec.at`
- `upstream/maps/packages/fs/tool-fs-search/src/{direct-call,search-core,presentation}.toml`
- `tools/dsh/probes/dsh-tool-fs-search-core{,-types}.ts`
- `tests/test_dsh_171_tool_fs_search_core.py`（5 个变异击杀锚点）
- `upstream/dsh.lock`（`[leaves."171"]`）、`tools/dsh/verify.py`（`PLAN_SPECS["171"]`）

## 验证结果
- `check-source 171`: `PASS`（`manifests=397 vendor=9 symbols=18`）
- `compare 171`: `PASS`（`vitest=22/22`, `auto_cases=3`, `traces=6`, `bin_sha256=b8b21f280a1eb11e`）
- `tests.test_dsh_171_tool_fs_search_core`: `Ran 4 tests in 1099.510s — OK`（5/5 变异被 `"TS vs Auto divergence"` 击杀）
- 代码纯净度：0 `.rs`、0 CRLF、0 禁用 token、barrel-only `*.index.*` 导入
