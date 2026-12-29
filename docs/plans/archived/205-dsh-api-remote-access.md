# PLAN-205 · `@deepseek-ai/dsh-api-remote-access` 方法级访问控制与快照流（**整包闭合 7/7**）

> 状态：已完成并归档（2026-12-29） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 提交：`ff4fcb0`（初始移植）+ `40a532e`（复审修复） · 报告：[交付报告](../../reports/205-dsh-api-remote-access.md) · 复审：[独立复审](../../reviews/205-dsh-api-remote-access.md)（Round 2 `VERDICT: PASS`，`blocking_findings: 0`）
> 上游包：`@deepseek-ai/dsh-api-remote-access`（全量 7 份源文件；`scc_deferred_sources = []`，**整包闭合 7/7**）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 范围

- `packages/api/remote-access/src/types.at` ← `packages/api/remote-access/src/types.ts`（blob `c598ee60a291643293038fe845f130c6c698c02d`）
- `packages/api/remote-access/src/snapshot.at` ← `packages/api/remote-access/src/snapshot.ts`（blob `ad3a490205a2294afbd0083a76d68b67fcfbc99c`）
- `packages/api/remote-access/src/index.at` ← `packages/api/remote-access/src/index.ts`（blob `98ee668ca4eff322105ec004d48f869dc05c5dc3`）
- `packages/api/remote-access/src/client/state.at` ← `packages/api/remote-access/src/client/state.ts`（blob `b0ee02b40058b9579da0b26d69ea5214be89e09a`）
- `packages/api/remote-access/src/client/when_allowed.at` ← `packages/api/remote-access/src/client/when-allowed.ts`（blob `e1c2ba890ca35c7b8b7363defb53955f3aed1149`）
- `packages/api/remote-access/src/client/mount.at` ← `packages/api/remote-access/src/client/mount.ts`（blob `68b868a8a798a085c513f76889868f9db69255e3`）
- `packages/api/remote-access/src/client/index.at` ← `packages/api/remote-access/src/client/index.ts`（blob `f3e5123b5b7fadb266e8eb5595dd188359c38152`）
- 映射：`upstream/maps/packages/api/remote-access/src/{types,snapshot,index,client/state,client/when-allowed,client/mount,client/index}.toml`
- 探针：`tools/dsh/probes/dsh-api-remote-access{,-types}.ts`
- Auto 规范：`packages/api/remote-access/tests/dsh_api_remote_access.spec.at`
- 单测：`tests/test_dsh_205_api_remote_access.py`
- `scc_deferred_sources`：`[]`

## 验收契约与结果

1. `python -B tools/dsh/verify.py check-source 205` — **PASS**（`symbols=25`，`manifests=397 vendor=9`）。
2. `packages/api/remote-access/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value` — **PASS**。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝 — **PASS**。
4. 6 项唯一锚点变异（含复审补加 `wrong_remote_access_prop_key`）全部被 `TS vs Auto divergence` 击杀 — **PASS**（`4/4 OK`，`1220.582s`）。
5. `python -B tools/dsh/verify.py compare 205` — **PASS**（`vitest=40/40 auto_cases=4 traces=8 bin_sha256=cdccc616d7401450`）。
6. 独立只读复审 — **Round 2 `VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 4`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`（待执行）。
