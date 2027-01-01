# PLAN-220 独立复审：`@deepseek-ai/dsh-api-session-controller` Client Session

- **复审结论**: `VERDICT: PASS`（`blocking_findings: 0`）
- **复审员**: `PLAN-220 Independent Reviewer`（`4e8bbd41-011a-478e-8363-a5f0e9c622d4`，只读独立子会话）
- **上游基线**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **对应源码**: `packages/api/session-controller/src/client/sessions/session.ts`（`1055L`, blob `60194de5eb5bed57fb2d4ba10032678b77b4eaea`）
- **实现提交**: `f155b43`（`packages/api/session-controller/src/client/sessions/session.at`，`2016L`）

## Round 1 发现与修复

| ID | 级别 | 位置 | 问题与修复 |
|:---|:---|:---|:---|
| B1 | Blocking | `session.at:1664–1665` (`older_fin`) | `ss_gp(req, "invalidated")` 未 `.share()` 即随后 `req.set_str("recovering", ...)` → 改为 `ss_gp(req.share(), "invalidated")` |
| B2 | Blocking | `session.at:561, 572` (`ss_observe_submission_event`) | `idx_v` 未 `.share()` 传入 `ss_num_f64` 后复用 → 改为 `ss_num_f64(idx_v.share())` |
| NB1 | Non-blocking | 17 处 `.tag() ==/!= 1` | 全部替换为常量 `TAG_NULL` |
| NB2 | Non-blocking | `prompt` `requestId` / `create_session` `options.projections` | 由 `tag() == TAG_UNDEF` 改为 `is_nullable(...)` 以匹配 JS `??` |
| NB3 | Non-blocking | `ss_finish_submission` / `ss_accept_prompt` | 回调 `this` 绑定传入 `settlement` / `opts` |
| NB4 | Non-blocking | `resync` / `dispose` | `events.dispose()` 同步异常包裹为 `promise_reject` |
| NB5 | Non-blocking | 探针覆盖度 | 在 `case_4` 增加非重叠 `agent/inbox/spliced` 保位分支（`start: 1, removedCount: 0`），并在 `case_1` 增加 `aftLeak` 检查；`older_fin` 失效恢复分支保留为非阻塞后续增强项 |

## Round 2 复验结论

- `B1`、`B2`、`NB1`–`NB4` 全部逐行核验通过；`NB5` 按上述范围部分补齐。
- 纯 Auto 合规：零 `.rs`、零 FFI、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 symlink/junction。
- `upstream/maps/packages/api/session-controller/src/client/sessions/session.toml`、`upstream/dsh.lock` `[leaves."220"]`、`tools/dsh/verify.py` `PLAN_SPECS["220"]`、`packages/api/session-controller/pac.at` 核验一致。
- `VERDICT: PASS`，`blocking_findings: 0`。
