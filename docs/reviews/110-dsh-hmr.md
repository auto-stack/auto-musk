# PLAN-110 独立复审 · `@deepseek-ai/dsh-hmr`（整包闭合 5/5）

## R1 复审（FAIL -> 已修复）

- **被审提交**: `6e42ea6`（base `fc6da94`）
- **复审子代理**: `4339fc78-c5ff-4a81-b436-c272a5479638`
- **结论**: `VERDICT: FAIL`（`blocking_findings: 4`, `non_blocking_findings: 5`）
- **阻塞问题**:
  1. `runtime.fibers` 在 `vendor/cordis/src/runtime.at:6340-6343` 是 `{ _rt_id, len_fn }` 对象而非 `TAG_ARRAY`，导致 `partialReload`/`planReplacement` 在真实运行时上获取空 fiber 列表。
  2. `dhmr_await_p` 静默吞没 rejected Promise，影响 6 处异步错误传播点。
  3. `svc_init` 未接线 `externals`/`hostModules`、watcher `change`/`ready`/`error`、`appReady` 与 profile 配置监听，`reload_cb` 未门控 `applicationReady`；`case_2` 绕过了 `svc_init`。
  4. `dhmr_reconcile_profile` 缺少 `evictDropped` 安全保护、`expiring failed imports` 与 `contained` 错误隔离。
- **修复提交**: `dc152e3`（`4 files changed, +484/-92`）—— 在 `vendor/cordis/src/runtime.at` 增 12 行暴露 `runtime.fibers.values()`（经 `compare 027` 零回归校验）；引入 `dhmr_runtime_fibers`、`dhmr_settle_p`、`dhmr_evict_dropped`、`dhmr_expire_failed_imports`、`dhmr_warn_contained`；补齐 `svc_init` 与 `Hmr.dispose()`；修复 `dhmr_glob_match_at` 的 `**/` 段边界；在双端探针补齐 `svc_init` watcher 派发与 `entry_fiber_replaced`/`new_runtime_registered`/`prev_runtime_intact` 真实断言。

## R2 复审（PASS）

- **被审提交**: `dc152e3`（diff `6e42ea6..dc152e3`）
- **复审子代理**: `abc3e841-6923-4fcd-b6ae-c46d653ac299`
- **结论**: `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 3`）
- **核查要点**:
  1. 工作树干净；全部 9 个文件 LF-only、零 `.rs`、零 `use.rs`、零 `extern "C"`、未引入 `prop_own_value`、跨包仅经 `.index` 桶导入。
  2. R1 全部 4 项阻塞缺陷均已闭合，经 `PLAN-027` 零回归与 `PLAN-110` 完整收据（`vitest=167/168`, `pending=1`, `first_diff=null`, `a2r`, `legacy_dispatches=0`, `auto-traces.jsonl` 与 `ts-traces.jsonl` 逐字节一致）验证；`task-34624` 完整突变与契约测试 `7/7 OK`（`1307.839s`）。
- **非阻塞问题（R2）**:
  1. `w_on_change`（`index.at:2567-2570`）仅在 `state == 1 && !truthy(val)` 时早退，`state == 0/2` 会继续派发。
  2. `svc_init`（`index.at:2678-2684`）对 3 个 profile `watchConfig` 注册使用 `dhmr_await_p`，可能吞掉注册拒绝。
  3. `svc_init`（`index.at:2698-2715`）创建了 watcher readiness promise `rdy` 但未等待其 settle。
