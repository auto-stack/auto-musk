# PLAN-163 · `@deepseek-ai/dsh-session-log-deepseek`

> 状态：实施中（`plan-163-dev`） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-session-log-deepseek`（2/2 源文件：`src/types.ts`、`src/index.ts`）

## 范围

- `packages/session/session-log-deepseek/src/types.at` ← `packages/session/session-log-deepseek/src/types.ts`（blob `13561cfe0dc088fb35ef4fbf1653dab0df64f17f`）
- `packages/session/session-log-deepseek/src/index.at` ← `packages/session/session-log-deepseek/src/index.ts`（blob `20d5dcf1383d98ace3f8476c5815685e55225af3`）
- 映射：`upstream/maps/packages/session/session-log-deepseek/src/{types,index}.toml`
- 探针：`tools/dsh/probes/dsh-session-log-deepseek{,-types}.ts`
- Auto 规范：`packages/session/session-log-deepseek/tests/dsh_session_log_deepseek.spec.at`
- 单测：`tests/test_dsh_163_session_log_deepseek.py`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 163` PASS（manifest、blob、symbol map）。
2. `packages/session/session-log-deepseek/` 零 `.rs`、零 CRLF、零 `use.rs`/`extern "C"`/`prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 5 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 163` PASS（含 `upload.spec.ts` + `config.spec.ts` + `feedback-composition.spec.ts` 全量上游 Vitest 与 3 条 Auto/TS 轨迹逐字节等价）。
6. 独立只读复审 `VERDICT: PASS`（0 blocking）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
