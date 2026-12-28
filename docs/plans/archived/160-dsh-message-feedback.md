# PLAN-160 · `@deepseek-ai/dsh-message-feedback`

> 状态：已完成并归档（2026-12-28） · 实现提交 `383c4d9` · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 交付报告：[docs/reports/160-dsh-message-feedback.md](../reports/160-dsh-message-feedback.md) · 独立复审：[docs/reviews/160-dsh-message-feedback.md](../reviews/160-dsh-message-feedback.md)（`VERDICT: PASS`，0 阻塞 / 5 非阻塞）
> 上游包：`@deepseek-ai/dsh-message-feedback`（2/2 源文件：`src/types.ts`、`src/index.ts`）
> 闭环意义：闭合 `packages/feedback/`（2/2：`command-feedback` + `message-feedback`）。

## 范围

- `packages/feedback/message-feedback/src/types.at` ← `packages/feedback/message-feedback/src/types.ts`（blob `a844ca9870eef41e8597e3b23261a321e387458f`）
- `packages/feedback/message-feedback/src/index.at` ← `packages/feedback/message-feedback/src/index.ts`（blob `647e4f03fa9c0de4e336aaa8bd962cb256d57cf4`）
- 映射：`upstream/maps/packages/feedback/message-feedback/src/{types,index}.toml`
- 探针：`tools/dsh/probes/dsh-message-feedback{,-types}.ts`
- Auto 规范：`packages/feedback/message-feedback/tests/dsh_message_feedback.spec.at`
- 单测：`tests/test_dsh_160_message_feedback.py`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 160` PASS（manifest、blob、symbol map）。
2. `packages/feedback/message-feedback/` 零 `.rs`、零 CRLF、零 `use.rs`/`extern "C"`/`prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 5 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 160` PASS（含 `message-feedback.spec.ts` + `loader-composition.spec.ts` 全量上游 Vitest 与 3 条 Auto/TS 轨迹逐字节等价）。
6. 独立只读复审 `VERDICT: PASS`（0 blocking）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
