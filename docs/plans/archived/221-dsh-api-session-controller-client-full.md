# PLAN-221: `@deepseek-ai/dsh-api-session-controller` Client Manager, Service & Entrypoint

- **状态**: `archived`（已完成）
- **实现提交**: `f90153b`
- **验证**: `check-source 221` PASS（`symbols=16`）；`compare 221` PASS（`vitest=173/173 auto_cases=4 traces=8 bin_sha256=2f72560871fb76eb`）；全量 `unittest` `4/4 OK`（8/8 变异击杀）；独立复审 `VERDICT: PASS`（`blocking_findings: 0`）。
- **分组**: `### Desktop 直连关键路径（PLAN-201+）`
- **上游基线**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-221/auto-musk` (`plan-221-dev`)
- **范围**: 3/40 文件（关闭 `client/` **19/19**，累计 **35/40**）：
  - `packages/api/session-controller/src/client/sessions/manager.ts` (`857L`, blob `e7450ca9734de87032f3d19f6143b1854421e39a`)
  - `packages/api/session-controller/src/client/sessions/service.ts` (`741L`, blob `86b1ad4757e97ef54f8e5ed1a49d3d6f202cf325`)
  - `packages/api/session-controller/src/client/index.ts` (`149L`, blob `b9600f36a66e72efe0ad6ffd9c29d0cf38916a55`)

## 验收契约

1. 纯 Auto 实现（零 `.rs`、零 FFI、零 CRLF、零禁用 token、零 symlink/junction/`deps`/`.am`）。
2. 3 份 symbol map 记录全部符号及 `[gaps]`。
3. `check-source 221` PASS。
4. `compare 221` PASS（6 份 Vitest spec 全通过，strict TS type probe，4 cases / 8 traces 逐字节一致）。
5. `tests/test_dsh_221_api_session_controller_client_full.py` `4/4 OK`（8/8 唯一锚点变异被 `"TS vs Auto divergence"` 击杀）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
7. `wt-guard.ps1` clean（rebase 前后）、`git range-diff`、`--ff-only` 合回、`main` replay `3/3 OK`。
