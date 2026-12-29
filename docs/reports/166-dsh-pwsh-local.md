# PLAN-166 交付报告 · `@deepseek-ai/dsh-pwsh-local`

- **包名**: `@deepseek-ai/dsh-pwsh-local`（2/2 源文件完整包）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **代码提交**: `9e81a85` + `ec4c995`（`plan-166-dev`）
- **复审结论**: `PASS`（0 blocking，见 [166-dsh-pwsh-local.md](../reviews/166-dsh-pwsh-local.md)）
- **解锁意义**: 解锁 `packages/shell/pwsh-sandbox` 与 `packages/terminal/terminal-bash`。

## 交付清单

- `packages/shell/pwsh-local/src/resolve.at` ← `src/resolve.ts`（blob `191abba96302911de54414a859f23c5073120ec2`）
- `packages/shell/pwsh-local/src/index.at` ← `src/index.ts`（blob `06b7c32d2eee597276663d84ac1d401efa58ce4f`）
- `upstream/maps/packages/shell/pwsh-local/src/{resolve,index}.toml`
- `tools/dsh/probes/dsh-pwsh-local{,-types}.ts`
- `packages/shell/pwsh-local/tests/dsh_pwsh_local.spec.at`
- `tests/test_dsh_166_pwsh_local.py`

## 重要发现

- 在 `a2x-rust/src/coll.rs:2064` 与 `rt.rs:3621` 证实 `Str.len()` 返回 **Unicode 标量数**（`chars().count()`），而非 UTF-8 字节数。已在本包全部字符串循环统一改用 `i < s.len()`，并在 `obs_stderr_read` 中以纯 Auto `pwl_utf8_byte_len` / `pwl_slice_utf8_bytes` 计算与切片 UTF-8 字节偏移（完全摆脱 `str_to_utf16`）。

## 验收结果

- `check-source 166`: PASS（`manifests=397 vendor=9 symbols=10`）
- `compare 166`: PASS（`vitest=46/46 auto_cases=3 traces=6 bin_sha256=d8559824b36f6608`；win32 上 `pending=2` 为上游 POSIX skip 与 `symlinkSync` `EPERM` 排除项，`vitest_extra_args=("--testTimeout=30000",)`）
- `tests.test_dsh_166_pwsh_local`: **`4/4 OK`**（`1786.414s`，5/5 变异均被 `"TS vs Auto divergence"` 击杀）
- 遗留说明：`vendor/cosmokit/src/string.at:295`（`str_to_utf16`）与 `packages/feedback/message-feedback/src/index.at:160-175` 仍为存量技术债，不在本计划范围内。
