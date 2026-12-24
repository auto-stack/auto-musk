# PLAN-110 交付报告 · `@deepseek-ai/dsh-hmr`（整包闭合 5/5，闭合 `packages/boot/` 4/4 与路线 1 6/6）

- **状态**: 已完成并通过独立只读复审（R1 `FAIL` 4 blocking -> 修复 `dc152e3` -> R2 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 3`）
- **提交**: `6e42ea6`（功能） + `dc152e3`（R1 修复 + `vendor/cordis` `runtime.fibers.values()` 暴露 + glob 段边界修复）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/boot/hmr/src/index.ts`（5/5 闭合，`scc_deferred_sources = []`），同步闭合 `packages/boot/`（4/4）与路线 1 全部 6 个小包（`dsh-lazy-require`、`dsh-anonymous-user-id`、`dsh-agent-tool-presentation`、`cordis-plugin-hmr`、`dsh-typert-registry`、`dsh-hmr`）。
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 027` & `compare 027` | `PASS`（`vendor/cordis/src/runtime.at` 新增 12 行 `runtime.fibers.values()` 零回归；`first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=79987b7e4366f038`） |
| `check-source 110` | `PASS`（`manifests=397`, `vendor=9`, `symbols=2`, `scc_deferred_sources=[]`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-110-7w5d00bh`） |
| `compare 110`（修复后） | `PASS`（Vitest `167/167` / `pending=1` / `total=168`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `a2r_dispatches=1`, `legacy_dispatches=0`, `bin_sha256=31a756a7e959d76b`, 含 `emitted_hmr_change: true`, `entry_fiber_replaced: true`, `new_runtime_registered: true`, `prev_runtime_intact: true`, `pending_reason: "host-module"`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-110-snnhfkdq`） |
| `test_dsh_110_hmr.py` + `011` | `7/7 OK`（`Ran 7 tests in 1307.839s -> OK`，2 负例 + 5/5 非等价变异被杀，含 `skip-hmr-change-emit`） |
| 独立复审 R1 / R2 | R1 `VERDICT: FAIL`（4 blocking，子代理 `4339fc78-c5ff-4a81-b436-c272a5479638`） -> R2 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 3`（子代理 `abc3e841-6923-4fcd-b6ae-c46d653ac299`） |

## Win32 上游 Vitest 单条排除说明

- **排除项**: `finds the host module graph through a process entry given as a link path`（`packages/boot/hmr/tests/package-reload.spec.ts:549`）
- **原因**: 在非特权 Windows 下对文件调用裸 `symlinkSync(main, entry)` 触发 `Error: EPERM: operation not permitted, symlink`，其余 167/168 条上游测试（`coordination.spec.ts` 13/13、`modules.spec.ts` 24/24、`package-manifest-dispatch.spec.ts` 32/32、`package-reload.spec.ts` 86/87、`profile.spec.ts` 9/9、`reconciliation.spec.ts` 3/3）全部通过。遵循 `tools/dsh/verify.py` 现有 Win32 `vitest_exclude_names` 先例记录排除。

## 关键基座修复

- `vendor/cordis/src/runtime.at`：`registry_plugin_impl` 原先仅在 `runtime.fibers` 暴露 `{ _rt_id, len_fn }`，现复用既有 `rt_fibers_values(rt_id)` 暴露 `values()`，使 `dsh_hmr` 的 `partialReload` 与 `planReplacement` 能在真实 Cordis 运行时上正确替换/回滚 fiber 并判定 `unmanaged-plugin`。
- `packages/boot/hmr/src/index.at`：`dhmr_glob_match_at` 修复 `**/` 段边界约束，避免 `"**/.*"` 误匹配 `"note.txt"`；`dhmr_settle_p` 修复异步 Promise 拒绝静默吞没问题。
