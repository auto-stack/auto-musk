# PLAN-208 · `@deepseek-ai/dsh-client-store` 客户端快照存储引擎（**整包闭合 2/2**）

> 状态：已完成并归档（2026-12-29） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-client-store`（全量 2 份源文件；`scc_deferred_sources = []`，解锁 `api/job-controller`、`api/workspace-controller`、`api/terminal-controller`、`api/session-controller`）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-172~199` 物理隔离）

## 范围

- `packages/client/store/src/contract.at` ← `packages/client/store/src/contract.ts`（blob `bb4136128e712885552e0a62b93391105f4728c6`）
- `packages/client/store/src/index.at` ← `packages/client/store/src/index.ts`（blob `09414e95e68895021df4aded5b3f42ea7f2c9c66`）
- 映射：`upstream/maps/packages/client/store/src/{contract,index}.toml`
- 探针：`tools/dsh/probes/dsh-client-store{,-types}.ts`
- Auto 规范：`packages/client/store/tests/dsh_client_store.spec.at`
- 单测：`tests/test_dsh_208_client_store.py`
- `scc_deferred_sources`：`[]`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 208` PASS（manifest、blob、symbol map）。
2. `packages/client/store/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 8 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 208` PASS（上游 spec `20/20` Vitest，4 个用例 / 8 条 Auto/TS 轨迹逐字节等价，严格 TS 类型探针 PASS）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
