# PLAN-162 · `@deepseek-ai/dsh-lsp`

> 状态：已完成并归档（2026-12-28） · 实现提交 `dabe8e6` · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 交付报告：[docs/reports/162-dsh-lsp.md](../reports/162-dsh-lsp.md) · 独立复审：[docs/reviews/162-dsh-lsp.md](../reviews/162-dsh-lsp.md)（`VERDICT: PASS`，0 阻塞 / 4 非阻塞）
> 上游包：`@deepseek-ai/dsh-lsp`（3/3 源文件：`src/brand.ts`、`src/types.ts`、`src/index.ts`）

## 范围

- `packages/lsp/lsp/src/brand.at` ← `packages/lsp/lsp/src/brand.ts`（blob `fe51a1ea00d834a6a9b8907e627c07f62453e3c2`）
- `packages/lsp/lsp/src/types.at` ← `packages/lsp/lsp/src/types.ts`（blob `2e61d019cac937ae1e21382663b23d211852b4a5`）
- `packages/lsp/lsp/src/index.at` ← `packages/lsp/lsp/src/index.ts`（blob `1c7028552c816b3342cce34a6892a4d43fc3a63b`）
- 映射：`upstream/maps/packages/lsp/lsp/src/{brand,types,index}.toml`
- 探针：`tools/dsh/probes/dsh-lsp{,-types}.ts`
- Auto 规范：`packages/lsp/lsp/tests/dsh_lsp.spec.at`
- 单测：`tests/test_dsh_162_lsp.py`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 162` PASS（manifest、blob、symbol map）。
2. `packages/lsp/lsp/` 零 `.rs`、零 CRLF、零 `use.rs`/`extern "C"`/`prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 5 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 162` PASS（`vitest=19/19` 与 3 条 Auto/TS 轨迹逐字节等价）。
6. 独立只读复审 `VERDICT: PASS`（0 blocking）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
