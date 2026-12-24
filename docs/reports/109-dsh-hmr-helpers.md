# PLAN-109 交付报告 · `@deepseek-ai/dsh-hmr` 辅助模块（第 1/2 片，4/5）

- **状态**: 已完成并通过独立只读复审（R1 `FAIL` 2 blocking -> 修复 `4eb1b55` -> R2 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 1`）
- **提交**: `d451e8a`（功能） + `4eb1b55`（R1 修复：`promise_reason(r)`、`ModuleFiles.refresh`、`orig` 归一化、`TAG_INT` 常量与探针加固）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/boot/hmr/src/{error,module-files,package-manifest,watch-config}.ts`（4/5；`scc_deferred_sources = ["packages/boot/hmr/src/index.ts"]` 推迟至 `PLAN-110`）
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 109` | `PASS`（`manifests=397`, `vendor=9`, `symbols=4`, `peer_checks=3`, `scc_deferred_sources=["packages/boot/hmr/src/index.ts"]`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-109-n1r_1ywb`） |
| `compare 109`（修复后） | `PASS`（Vitest `68/68` / `pending=1` / `total=69`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `a2r_dispatches=1`, `legacy_dispatches=0`, `bin_sha256=3fa0def531a757b1`, 含 `after_refresh_stale: false`, `rejected_refresh_logged: true`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-109-xro1g209`） |
| `test_dsh_109_hmr_helpers.py` + `011` | `7/7 OK`（`Ran 7 tests in 1430.245s -> OK`，2 负例 + 5/5 非等价变异被杀，含变异 #4 锚定 `pm_is_checked_key`） |
| 独立复审 R1 / R2 | R1 `VERDICT: FAIL`（2 blocking，子代理 `6994e8b2-1fec-418a-b6dd-45d0373a4b97`） -> R2 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 1`（子代理 `f72d858c-dc28-44e0-9997-68a0be9948e6`） |

## Win32 上游 Vitest 单条排除说明

- **排除项**: `continues to the enclosing scope after the manifest is deleted`（`packages/boot/hmr/tests/package-manifest.spec.ts:380`）
- **原因**: 在 Windows + Node `v25.2.1` 下，`internal/modules/package_json_reader.getPackageScopeConfig()` 返回普通 Windows 路径（`C:\...\packages\package.json`），而上游测试硬编码期望 `toNamespacedPath(enclosing)`（`\\?\C:\...`）。通过 `node --expose-internals` 已实测确认系 Node v25.2.1 Win32 原生行为差异，其余 68/69 条上游测试（`error.spec.ts` 9/9、`module-files.spec.ts` 2/2、`package-manifest.spec.ts` 38/39、`watch-config.spec.ts` 19/19）全部通过。遵循 `tools/dsh/verify.py` 现有 Win32 `vitest_exclude_names` 先例记录排除。

## 关键实现发现

- `a2x_runtime.rs` / `a2x-rust/src/rt.rs:3620-3660` 确认 Auto 中 `Str.len()`、`char_at`、`slice` 均按 Unicode 标量索引，`char.from_codepoint(0xD800..0xDFFF)` 返回 `Err(AutoTrap::InvalidScalar)`。因此在 `package_manifest.at` 中使用标量索引剥离 BOM，并通过 `pm_preprocess_json_surrogates` 在 `js_json_parse` 之前预扫描合法代理对与孤立代理项。
