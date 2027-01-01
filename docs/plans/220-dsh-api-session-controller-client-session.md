# PLAN-220: `@deepseek-ai/dsh-api-session-controller` Client Session (`client/sessions/session.ts`)

- **状态**: `in_progress`
- **分组**: `### Desktop 直连关键路径（PLAN-201+）`
- **上游基线**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-220/auto-musk` (`plan-220-dev`)
- **范围**: 1/40 文件（累计 **32/40**）：`packages/api/session-controller/src/client/sessions/session.ts` (`1055L`, blob `60194de5eb5bed57fb2d4ba10032678b77b4eaea`)

## 验收契约

1. 纯 Auto 实现（零 `.rs`、零 FFI、零 CRLF、零禁用 token、零 symlink/junction/`deps`/`.am`）。
2. `upstream/maps/packages/api/session-controller/src/client/sessions/session.toml` 记录全部符号及 `[gaps]`（`Date.now` / `requestAnimationFrame` / `console.error` / `atob`）。
3. `check-source 220` PASS。
4. `compare 220` PASS（Vitest `114/114`，strict TS type probe，4 cases / 8 traces 逐字节一致）。
5. `tests/test_dsh_220_api_session_controller_client_session.py` `4/4 OK`（8/8 唯一锚点变异被 `"TS vs Auto divergence"` 击杀）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
7. `wt-guard.ps1` clean（rebase 前后）、`git range-diff`、`--ff-only` 合回、`main` replay `3/3 OK`。
