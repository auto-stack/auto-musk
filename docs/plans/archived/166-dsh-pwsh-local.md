# PLAN-166 · `@deepseek-ai/dsh-pwsh-local`

> 状态：已完成（`VERDICT: PASS`，已复审通过） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-pwsh-local`（2/2 源文件：`src/resolve.ts`、`src/index.ts`）
> 解锁意义：解锁 `packages/shell/pwsh-sandbox` 与 `packages/terminal/terminal-bash`。

## 范围

- `packages/shell/pwsh-local/src/resolve.at` ← `packages/shell/pwsh-local/src/resolve.ts`（blob `191abba96302911de54414a859f23c5073120ec2`）
- `packages/shell/pwsh-local/src/index.at` ← `packages/shell/pwsh-local/src/index.ts`（blob `06b7c32d2eee597276663d84ac1d401efa58ce4f`）
- 映射：`upstream/maps/packages/shell/pwsh-local/src/{resolve,index}.toml`
- 探针：`tools/dsh/probes/dsh-pwsh-local{,-types}.ts`
- Auto 规范：`packages/shell/pwsh-local/tests/dsh_pwsh_local.spec.at`
- 单测：`tests/test_dsh_166_pwsh_local.py`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 166` PASS（manifest、blob、symbol map）。
2. `packages/shell/pwsh-local/` 零 `.rs`、零 CRLF、零 `use.rs`/`extern "C"`/`prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 5 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 166` PASS（含 `executor.spec.ts` + `settings.spec.ts` 全量上游 Vitest：win32 为 `46` pass / `2` pending、非 win32 为 `47` pass / `1` pending，共 `48` 项，以及 3 条 Auto/TS 轨迹逐字节等价）。
6. 独立只读复审 `VERDICT: PASS`（0 blocking）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
