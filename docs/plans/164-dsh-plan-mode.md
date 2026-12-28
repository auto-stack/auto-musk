# PLAN-164 · `@deepseek-ai/dsh-plan-mode`

> 状态：实施中（`plan-164-dev`） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-plan-mode`（3/3 源文件：`src/types.ts`、`src/client.ts`、`src/index.ts`）
> 闭环意义：**闭合 `packages/plan/`（1/1）**。

## 范围

- `packages/plan/plan-mode/src/types.at` ← `packages/plan/plan-mode/src/types.ts`（blob `b8f3257ba5ca75106e3878aab1619f140bd58525`）
- `packages/plan/plan-mode/src/client.at` ← `packages/plan/plan-mode/src/client.ts`（blob `4c2e281d7b5d1bdb86223b8d38a692f55adee21a`）
- `packages/plan/plan-mode/src/index.at` ← `packages/plan/plan-mode/src/index.ts`（blob `06af5c282831944ad8194f78fe85b65614e3b548`）
- 映射：`upstream/maps/packages/plan/plan-mode/src/{types,client,index}.toml`
- 探针：`tools/dsh/probes/dsh-plan-mode{,-types}.ts`
- Auto 规范：`packages/plan/plan-mode/tests/dsh_plan_mode.spec.at`
- 单测：`tests/test_dsh_164_plan_mode.py`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 164` PASS（manifest、blob、symbol map）。
2. `packages/plan/plan-mode/` 零 `.rs`、零 CRLF、零 `use.rs`/`extern "C"`/`prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 5 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 164` PASS（含 `plan-mode.spec.ts` + `initialization.spec.ts` + `integration.spec.ts` + `projection.spec.ts` 全量上游 Vitest 与 3 条 Auto/TS 轨迹逐字节等价）。
6. 独立只读复审 `VERDICT: PASS`（0 blocking）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
