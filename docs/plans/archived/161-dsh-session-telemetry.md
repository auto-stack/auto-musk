# PLAN-161 · `@deepseek-ai/dsh-session-telemetry`

> 状态：已完成并归档（2026-12-28） · 实现提交 `1e72b70` · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 交付报告：[docs/reports/161-dsh-session-telemetry.md](../reports/161-dsh-session-telemetry.md) · 独立复审：[docs/reviews/161-dsh-session-telemetry.md](../reviews/161-dsh-session-telemetry.md)（`VERDICT: PASS`，0 阻塞 / 4 非阻塞）
> 上游包：`@deepseek-ai/dsh-session-telemetry`（2/2 源文件：`src/coordinator.ts`、`src/index.ts`）

## 范围

- `packages/session/session-telemetry/src/coordinator.at` ← `packages/session/session-telemetry/src/coordinator.ts`（blob `fa21a5ae417c147e3def7c0b046758fadcb6926d`）
- `packages/session/session-telemetry/src/index.at` ← `packages/session/session-telemetry/src/index.ts`（blob `25ffb44433e7f484e01a382d15c8b9b005b5b832`）
- 映射：`upstream/maps/packages/session/session-telemetry/src/{coordinator,index}.toml`
- 探针：`tools/dsh/probes/dsh-session-telemetry{,-coordinator}.ts`
- Auto 规范：`packages/session/session-telemetry/tests/dsh_session_telemetry.spec.at`
- 单测：`tests/test_dsh_161_session_telemetry.py`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 161` PASS（manifest、blob、symbol map）。
2. `packages/session/session-telemetry/` 零 `.rs`、零 CRLF、零 `use.rs`/`extern "C"`/`prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 5 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 161` PASS（含 `telemetry.spec.ts` + `redact.spec.ts` 全量上游 Vitest 与 3 条 Auto/TS 轨迹逐字节等价）。
6. 独立只读复审 `VERDICT: PASS`（0 blocking）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
