# PLAN-167 交付报告 · `@deepseek-ai/dsh-tool-pwsh`

- **包名**: `@deepseek-ai/dsh-tool-pwsh`（3/3 源文件完整包）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **代码提交**: `41c9cd6` + `550dba9`（`plan-167-dev`）
- **复审结论**: `PASS`（0 blocking，见 [167-dsh-tool-pwsh.md](../reviews/167-dsh-tool-pwsh.md)）

## 交付清单

- `packages/shell/tool-pwsh/src/render.at` ← `src/render.ts`（blob `e923eefe03c8795c4c3122c1e7b4831dba29be71`）
- `packages/shell/tool-pwsh/src/background.at` ← `src/background.ts`（blob `120e595b04967d7188da37cd71ef29cb497e74c2`）
- `packages/shell/tool-pwsh/src/index.at` ← `src/index.ts`（blob `1a5eac1e7dbc867cc5cc7a30f62fdd5d3eec7986`）
- `upstream/maps/packages/shell/tool-pwsh/src/{render,background,index}.toml`
- `tools/dsh/probes/dsh-tool-pwsh{,-types}.ts`
- `packages/shell/tool-pwsh/tests/dsh_tool_pwsh.spec.at`
- `tests/test_dsh_167_tool_pwsh.py`

## 验收结果

- `check-source 167`: PASS（`manifests=397 vendor=9 symbols=14`）
- `compare 167`: PASS（上游 5 套 spec 共 **`vitest=111/111`**、`auto_cases=3`、`traces=6`、`bin_sha256=51030d66982bf55b`、`vitest_extra_args=("--testTimeout=30000",)`、`ts_typeprobe_relaxed_any=True`）
- `tests.test_dsh_167_tool_pwsh`: **`4/4 OK`**（`1734.435s`，5/5 变异均被 `"TS vs Auto divergence"` 击杀）
- 标量字符串语义对齐：`render.at`、`background.at`、`index.at` 全部使用 `i < s.len()`（Unicode 标量数），零 `str_to_utf16`。
