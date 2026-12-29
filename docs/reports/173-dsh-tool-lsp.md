# PLAN-173 交付报告：`@deepseek-ai/dsh-tool-lsp`

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-lsp` (`packages/lsp/tool-lsp`, **2/2 完整包闭合**, 438L)
- **Review Verdict**: `PASS`（次轮 `9eb08b8`，0 阻塞问题，见 [173-dsh-tool-lsp.md](../reviews/173-dsh-tool-lsp.md)）

## 交付内容
- `packages/lsp/tool-lsp/src/render.at`（镜像 `render.ts`，193L）
- `packages/lsp/tool-lsp/src/index.at`（镜像 `index.ts`，245L）
- `packages/lsp/tool-lsp/pac.at`、`packages/lsp/tool-lsp/tests/dsh_tool_lsp.spec.at`
- `upstream/maps/packages/lsp/tool-lsp/src/{render,index}.toml`
- `tools/dsh/probes/dsh-tool-lsp{,-types}.ts`
- `tests/test_dsh_173_tool_lsp.py`（5 个变异击杀锚点）
- `upstream/dsh.lock`（`[leaves."173"]`, `scc_deferred_sources = []`）、`tools/dsh/verify.py`（`PLAN_SPECS["173"]`）

## 验证结果
- `check-source 173`: `PASS`（`manifests=397 vendor=9 symbols=14`）
- `compare 173`（修复后 `9eb08b8`）: `PASS`（`vitest=51/51`, `auto_cases=3`, `traces=6`, `bin_sha256=28d400daca14497c`）
- `tests.test_dsh_173_tool_lsp`（修复前 `6113107`）: `test_01`/`02`/`04` `OK`，替换第 5 组变异为 `skip_inject_working_directory` 后 `test_01` + `test_03` `2/2 OK`（`1378.228s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）
- 代码纯净度：0 `.rs`、0 `.pyc`、0 CRLF、0 禁用 token、barrel-only `*.index.*` 导入
