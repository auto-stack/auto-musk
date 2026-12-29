# PLAN-170 交付报告：`@deepseek-ai/dsh-tool-bash-persistent`

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-bash-persistent` (`packages/shell/tool-bash-persistent`, **1/1 完整包**)
- **Review Verdict**: `PASS`（0 阻塞问题，见 [170-dsh-tool-bash-persistent.md](../reviews/170-dsh-tool-bash-persistent.md)）

## 交付内容
- `packages/shell/tool-bash-persistent/src/index.at`（镜像 `index.ts`，488L）
- `packages/shell/tool-bash-persistent/pac.at`、`packages/shell/tool-bash-persistent/tests/dsh_tool_bash_persistent.spec.at`
- `upstream/maps/packages/shell/tool-bash-persistent/src/index.toml`
- `tools/dsh/probes/dsh-tool-bash-persistent{,-types}.ts`
- `tests/test_dsh_170_tool_bash_persistent.py`（5 个变异击杀锚点）
- `upstream/dsh.lock`（`[leaves."170"]`）、`tools/dsh/verify.py`（`PLAN_SPECS["170"]`）

## 验证结果
- `check-source 170`: `PASS`（`manifests=397 vendor=9 symbols=4`）
- `compare 170`（加固前）: `PASS`（`vitest=26/26`, `pending=1` win32, `auto_cases=3`, `traces=6`, `bin_sha256=64f1a54f799e9089`）
- 加固后 `tests.test_dsh_170_tool_bash_persistent`: `test_01`/`02`/`04` `OK`（`1260.810s`）、`test_03_mutations_killed` `OK`（`801.355s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）
- 代码纯净度：0 `.rs`、0 CRLF、0 禁用 token、barrel-only `*.index.*` 导入
