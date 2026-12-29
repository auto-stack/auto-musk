# PLAN-207 · `@deepseek-ai/dsh-credentials-local` 本地凭证文件存储与分层解析（**整包闭合 1/1，闭合 `packages/credentials/` 4/4**）

> 状态：已完成并归档（2026-12-29） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-credentials-local`（全量 1 份源文件；`scc_deferred_sources = []`，**闭合 `packages/credentials/` 4/4**）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-170~199` 物理隔离）

## 范围

- `packages/credentials/credentials-local/src/index.at` ← `packages/credentials/credentials-local/src/index.ts`（blob `c767adea73ca15db08b6e57d6bf0d673d2e86f57`）
- 映射：`upstream/maps/packages/credentials/credentials-local/src/index.toml`
- 探针：`tools/dsh/probes/dsh-credentials-local{,-types}.ts`
- Auto 规范：`packages/credentials/credentials-local/tests/dsh_credentials_local.spec.at`
- 单测：`tests/test_dsh_207_credentials_local.py`
- `scc_deferred_sources`：`[]`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 207` PASS（manifest、blob、symbol map）。
2. `packages/credentials/credentials-local/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 8 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 207` PASS（6 份上游 spec `118/119` Vitest + `1` win32 skipIf，4 条 Auto/TS 轨迹逐字节等价）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
