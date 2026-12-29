# PLAN-169 交付报告：`@deepseek-ai/dsh-tool-pwsh-persistent`

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-pwsh-persistent` (`packages/shell/tool-pwsh-persistent`, **1/1 完整包**)
- **Review Verdict**: `PASS`（第 2 轮，0 阻塞问题，见 [169-dsh-tool-pwsh-persistent.md](../reviews/169-dsh-tool-pwsh-persistent.md)）

## 交付内容
- `packages/shell/tool-pwsh-persistent/src/index.at`（镜像 `index.ts`，500L）
- `packages/shell/tool-pwsh-persistent/pac.at`、`packages/shell/tool-pwsh-persistent/tests/dsh_tool_pwsh_persistent.spec.at`
- `upstream/maps/packages/shell/tool-pwsh-persistent/src/index.toml`
- `tools/dsh/probes/dsh-tool-pwsh-persistent{,-types}.ts`
- `tests/test_dsh_169_tool_pwsh_persistent.py`（5 个变异击杀锚点，含严格 ```` ```$a ```` 美元转义检查）
- `upstream/dsh.lock`（`[leaves."169"]`）、`tools/dsh/verify.py`（`PLAN_SPECS["169"]`）

## 验证结果
- `check-source 169`: `PASS`（`manifests=397 vendor=9 symbols=4`）
- `compare 169`: `PASS`（`vitest=48/48`, `auto_cases=3`, `traces=6`, `bin_sha256=d289a28550e4b20b`）
- `python -B -m unittest tests.test_dsh_169_tool_pwsh_persistent -v`: `4/4 OK`（`1251.747s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）
- 代码纯净度：0 `.rs`、0 CRLF、0 禁用 token、barrel-only `*.index.*` 导入
