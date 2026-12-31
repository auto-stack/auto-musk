# PLAN-218 独立复审记录 · `@deepseek-ai/dsh-api-session-controller` Host 子控制器批次（第 2 批，6/40，累计 16/40）

- **复审子代理**: `2b2d45f4-d927-4342-bb38-8e1296812ed7`（只读独立复审）
- **上游锚点**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Round 1 基线**: `901dc2a8cae9cabc15e72f9568ca047a19c5a81c` → **VERDICT: FAIL**（`blocking_findings: 4`, `non_blocking_findings: 7`）
- **Round 2 基线**: `035d7abdb4c2852df3f9b42a55821af9eda5c108` → **VERDICT: PASS**（`blocking_findings: 0`, `non_blocking_findings: 6`）

## Round 1 Blocking Findings 修复与 Round 2 核验

| # | 位置 | 问题 | 修复与验证 | 状态 |
|:---|:---|:---|:---|:---|
| 1 | `history/listener.at:721-745` | 外部 buffer 时 `el_events` 同步抛错而非在首 `.next()` 异步拒绝 | 返回 async iterator，首 `.next()` 拒绝 `Error("Consume the externally owned history buffer directly")`；probe `extEvErr` 覆盖 | 已修复 |
| 2 | `history/listener.at:390-531, 627-663` | 急切物化 `el_transform` 批量结果导致 `EventListener` 中途销毁后仍吐出后续事件 | 新增 `lb_open_iterable`/`lb_pull_pending_iter` 惰性迭代，`el_tf_next` 逐项检查 `el.disposes.length === 0`；probe `midBatchFirstSeq: 0 / midBatchDoneAfterDispose: true` 覆盖 | 已修复 |
| 3 | `history/controller.at:549-550` | `using_obs_err` 包裹了 `using_obs_ok`，误映射后置中止与回调异常 | 将 `using_obs_err` 直接挂在 `observeSession` promise 之后，再链式接 `using_obs_ok`；probe `cbRawCode: "SESSION_QUERY_SESSION_NOT_FOUND"` 覆盖 | 已修复 |
| 4 | `state/controller.at:265-276, 469-478` | `sc_wait_cleanup` 未等待 `nextPromise` settle 即调用 `gen.return()`、`timer.dispose()` 与 `assistantOutput()` | 链式接入 `wait_after_next_settled`，待 `nextPromise` settle（吞错）后再执行 `gen.return()`、`timer.dispose()` 与 `assistantOutput()` | 已修复 |

## 同步修复的 Non-Blocking 项与变异修正

- `history/assistant_stream.at`: `ha_throw_if_aborted` 在 `signal.reason === undefined` 时抛出标准 `AbortError`。
- `web/controller.at`: `follow_next` 缓存 `spec` 不重复计算；`obs.retain()` 包入 `try/catch` 确保释放 `obs`；`done === true` 时早退销毁 `obs`。
- `history/controller.at`: `obs_disp_ok`/`obs_disp_err` 增加 `disposed` 守卫防止二次销毁。
- `history/listener.at`: 移除冗余 `iterable.tag() == 9`。
- `tests/test_dsh_218_api_session_controller_subcontrollers.py`: 修正 `state_ctrl_drop_rpc_id` 瞄准携带 `rpc-1` 的 `nextTurn` 分支（全部 8 项锚点唯一）。

## 遗留 Non-Blocking 项（6，无阻塞）

1. `history/controller.at` (`observe_event`/`observe_projections`) 与 `state/controller.at` (`observe_state`) 提前构造 listener 而非首 `.next()` 延迟构造。
2. `history/listener.at` (`lb_iter_return`/`el_iter_return`/`pl_iter_return`) 在首 `.next()` 前调用 `.return()` 也会销毁 buffer/listener。
3. `history/listener.at:740` (`el_ext_err_next`) 后续 `.next()` 再次拒绝而非返回 `{ done: true }`（无 `done` 标记）。
4. `state/controller.at:469-478` (`wait_after_next_settled`) 若异常 mock 的 `gen.return()` 同步抛错，`timer` 未在 `on_err` 中释放。
5. `hc_err_msg`/`sc_expired`/`sc_has_own`/`sc_pending_input` 的轻微 JS 类型判断近似。
6. `lb_open_iterable` 静默将非可迭代值视为空；`el_tf_next` 检查 `TAG_UNDEF` 而非 nullish。

## 最终结论

- `VERDICT: PASS`
- `blocking_findings: 0`
- `non_blocking_findings: 6`
