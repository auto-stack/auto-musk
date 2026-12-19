# PLAN-051 独立复审报告 · `@deepseek-ai/dsh-session` Surface 层视图、事件元数据校验、投影与增量管理器（第 2/3 片）

- **复审结论**：**`PASS`**
- **blocking_findings**：`0`
- **non_blocking_findings**：`5`
- **被审提交**：`18553710642fd431d90d86333204e296cf824d35`（分支 `plan-051-dev`，worktree `D:/autostack/.wt/musk-051/auto-musk`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：`PLAN-051 Independent Reviewer`（`3716f347-a6ba-4cff-8640-2f51a8f2a782`，只读）

## 已核验通过项

- **逐行语义审计（`surface.at` vs 固定 RC5 `surface.ts`）**：
  - 谓词（`isSurfaceEligibleType`、`isSurfaceEvent`、`isAppendSurfaceEvent`、`isReplacementSurfaceEvent`）：全部 5 种合格事件类型与 `surfaceOp` 判定完全一致。
  - `deriveEventMessage`：按十进制 `seq` 覆盖、`user/message` -> `data`、空 `system`/`developer`/`assistant` -> `null`、`tool/result` -> `data.message`、其余 -> `null`（详见非阻塞 #3）。
  - `validateSessionEventData`：`developer/message` <-> `role === "developer"`、工具变更块要求 developer 角色、非空 `toolName`、禁用内联 `tool`、`headerSeq` 当且仅当存在 `tool-addition`、`request/header` 禁用 `system`/空 `tools`/空 `adapterDefaults`、`tool/result` 含 `error` 时要求 `isError === true`。
  - `validateSurfaceMetadata` / `surfaceOpOf` / `isReplaceOp` / `assertSourceEventReferences`：未知 `ignorable: true` 跳过、非合格类型拒绝、精确 3 键 `isReplaceOp`、`startSeq`/`endSeq < seq`、`assistant/message` 禁用 `sourceEventSeqs`、`arr_has_slot` 稠密检查、重复先于因果检查、完整遮蔽覆盖检查（详见非阻塞 #5）。
  - `assertDeveloperHeader`、`isDeepEqualJson`、`assertToolResultRewrite`、`assertSystemHeadRewrite`、`foldSurface` 及 `SurfaceManager`（含 `baseSeq`、`validate_next`、`prepare_batch` 快速/隔离路径、`commit_batch`、`replace_generation`、`content_generation`、`assert_projections` 与 6 处 `.has_pending = .has_pending` A2R `&mut self` 推断标记）全部与上游对齐（详见非阻塞 #4）。
- **纯净度与仓库卫生**：`packages/core/session/` 下零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `proxy_set(..., JsVal.of_undefined())`、零 `0.0d / 0.0d`、零 `Str` `<`/`>`/`<=`/`>=`；全部跨包 `use` 仅经 `<pkg>.index.*`；`OffloadProjCb` 仅 2 字段（`tag Str`、`state JsVal`）；全部 6 项受检文件 LF-only（`0` CRLF）；`wt-guard: clean`。
- **锁文件、映射、探针与测试**：`upstream/dsh.lock` `[leaves."051"]` blob SHA 与 `scc_deferred_sources`（`preparation.ts`、`index.ts`）精确匹配；`surface.toml` 全部 14 项导出符号与 20 项已列 helper 精确匹配（详见非阻塞 #1）；`PLAN_SPECS["051"]`（`vitest=75`、`pending=0`、`ts_typeprobe_exact_optional=False` 理由）与 `tests/test_dsh_051_session_surface.py`（2 负控 + 4 语义变异）准确完整。
- **复审独立运行命令结果**：
  - `wt-guard.ps1`：`wt-guard: clean — D:\autostack\.wt\musk-051\auto-musk 下无任何 reparse point`
  - `check-source 051`：`check-source PASS plan=051 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-051-8h5vmswk`（exit 0）
  - `compare 051`：`compare PASS plan=051 vitest=75/75 auto_cases=4 traces=8 bin_sha256=6fb4be668d72d83b out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-051-cbup9z28`（exit 0，`vitest_pending_count=0`，`type_probe=0`，`trace_steps_compared=8`，`first_diff=null`，`proof.engine="a2r"`，`a2r_dispatches=1`，`legacy_dispatches=0`）

## 非阻塞观察（`non_blocking_findings: 5`）

1. **`upstream/maps/packages/core/session/src/surface.toml` (`[auto_only_helpers]`)** — 7 private helper functions defined in `packages/core/session/src/surface.at` are omitted from `[auto_only_helpers]`: `has_i64` (L343), `read_window_event` (L417), `is_json_num_tag` (L518), `json_num_eq` (L522), `find_node_idx` (L589), `find_projection_for_type` (L730), `has_same_proj_ref` (L746). All 14 exported symbols and all 20 listed helpers match exactly (`check-source 051` passes).
2. **`docs/plans/051-dsh-session-surface.md:35`** — Mentions `prepare_batch_plan` / `commit_batch_plan` and `SurfaceCallable`, whereas the committed implementation uses `SurfaceManager.prepare_batch` / `SurfaceManager.commit_batch` (`packages/core/session/src/surface.at:1033,1081`) and `OffloadProjCb` (`packages/core/session/tests/session_surface.spec.at:59`).
3. **`packages/core/session/src/surface.at:148-150`** (`derive_event_message`) — Uses `projected_messages.has_own(JsKey.str(k.clone()))` without checking whether the looked-up value is `TAG_UNDEFINED`. Upstream `surface.ts:127-128` checks `projected !== undefined`. Benign because projected `Message` entries are objects, never `undefined`.
4. **`packages/core/session/src/surface.at:775`** (`plan_surface_event`) — Builds `p_ctx.events` eagerly via `make_proj_events_val(events, candidates)` rather than upstream's lazy memoized getter (`surface.ts:530`). Behaviorally equivalent for readers of `context.events`.
5. **`packages/core/session/src/surface.at:361,505`** (`assert_source_event_references`, `validate_surface_metadata`) — Calls `safe_int_to_i64(ev_seq_v.share())`, which silently returns `0i64` when `event.seq` is not a safe integer (e.g., if `validate_surface_metadata` is invoked directly on an untyped malformed event), whereas JS `source >= undefined` evaluates to `false`. `plan_surface_event` explicitly rejects non-event-seq values at L761 before calling metadata validation.
