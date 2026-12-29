# PLAN-167 · `@deepseek-ai/dsh-tool-pwsh`

> 状态：已完成（`VERDICT: PASS`，已复审通过） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-tool-pwsh`（3/3 源文件：`src/render.ts`、`src/background.ts`、`src/index.ts`）

## 范围

- `packages/shell/tool-pwsh/src/render.at` ← `packages/shell/tool-pwsh/src/render.ts`（blob `e923eefe03c8795c4c3122c1e7b4831dba29be71`）
- `packages/shell/tool-pwsh/src/background.at` ← `packages/shell/tool-pwsh/src/background.ts`（blob `120e595b04967d7188da37cd71ef29cb497e74c2`）
- `packages/shell/tool-pwsh/src/index.at` ← `packages/shell/tool-pwsh/src/index.ts`（blob `1a5eac1e7dbc867cc5cc7a30f62fdd5d3eec7986`）
- 映射：`upstream/maps/packages/shell/tool-pwsh/src/{render,background,index}.toml`
- 探针：`tools/dsh/probes/dsh-tool-pwsh{,-types}.ts`
- Auto 规范：`packages/shell/tool-pwsh/tests/dsh_tool_pwsh.spec.at`
- 单测：`tests/test_dsh_167_tool_pwsh.py`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 167` PASS（manifest、blob、symbol map）。
2. `packages/shell/tool-pwsh/` 零 `.rs`、零 CRLF、零 `use.rs`/`extern "C"`/`prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 5 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 167` PASS（含上游全部 spec 全量 Vitest 与 3 条 Auto/TS 轨迹逐字节等价）。
6. 独立只读复审 `VERDICT: PASS`（0 blocking）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
