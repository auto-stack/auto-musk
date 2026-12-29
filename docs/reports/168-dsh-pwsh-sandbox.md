# PLAN-168 交付报告：`@deepseek-ai/dsh-pwsh-sandbox`

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-pwsh-sandbox` (`packages/shell/pwsh-sandbox`, **2/2 完整包**)
- **Review Verdict**: `PASS`（0 阻塞问题，见 [168-dsh-pwsh-sandbox.md](../reviews/168-dsh-pwsh-sandbox.md)）

## 交付内容
- `packages/shell/pwsh-sandbox/src/helpers.at`（镜像 `helpers.ts`，复用 `dsh_sandbox.index` 诊断实现并补齐 `classify_denial` 与 VFS 测试钩子）
- `packages/shell/pwsh-sandbox/src/index.at`（镜像 `index.ts`，`SandboxPwshExecutor` 继承 `PwshLocalExecutor`）
- `packages/shell/pwsh-sandbox/pac.at`、`packages/shell/pwsh-sandbox/tests/dsh_pwsh_sandbox.spec.at`
- `upstream/maps/packages/shell/pwsh-sandbox/src/{helpers,index}.toml`
- `tools/dsh/probes/dsh-pwsh-sandbox{,-types}.ts`
- `tests/test_dsh_168_pwsh_sandbox.py`（5 个变异击杀锚点）
- `upstream/dsh.lock`（`[leaves."168"]`）、`tools/dsh/verify.py`（`PLAN_SPECS["168"]`）

## 验证结果
- `check-source 168`: `PASS`（`manifests=397 vendor=9 symbols=7`）
- `compare 168`: `PASS`（`vitest=29/29`, `pending=2` win32 POSIX skip, `auto_cases=3`, `traces=6`, `bin_sha256=bd4a6ced268add37`）
- `python -B -m unittest tests.test_dsh_168_pwsh_sandbox -v`: `4/4 OK`（`1635.623s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）
- 代码纯净度：0 `.rs`、0 CRLF、0 禁用 token、barrel-only `*.index.*` 导入
