# PLAN-052 独立复审报告 · `@deepseek-ai/dsh-session` 会话核心、存储服务与入口桶（第 3/3 片，闭合 `10/10`）

- **复审结论**：**`PASS`**（R1 `FAIL`、`blocking_findings: 2` → R2 **`PASS`**、`blocking_findings: 0`）
- **blocking_findings**：`0`
- **non_blocking_findings**：`7`
- **被审提交**：
  - R1 基线：`c8afb7ccd5a17534f987e61b8643a9c492fe8b99`（`plan-052-dev`）
  - R2 修复：`a3e5aa7b36a51e513850e776b1f6a549d5702a2a`（`plan-052-dev`，delta `c8afb7c..a3e5aa7`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：`PLAN-052 Independent Reviewer`（`0c4b2bce-9032-47dc-aedb-ea1150efe7c5`，只读）

## R1 阻塞项与 R2 修复核验

1. **R1 阻塞 #1 已解决（`flush_settle` 按注册顺序拒绝而非按完成顺序拒绝）**：
   - `packages/core/session/src/index.at` `store_flush_impl`（L1589–1601）与 `flush_settle`（L1906–1932）新增 `count` 与 `rejectedFlags` 布尔数组，移除死字段 `hasErr` / `firstErr`。
   - `rem == 0` 时按 `k = 0..count-1` 注册顺序扫描首个被拒槽位并以 `rs.arr_get(first_rej)` 拒绝（保留 `reject(undefined)`），全成功则 resolve `true`，与上游 `Promise.allSettled` + `results.find(r => r.status === 'rejected')`（`index.ts:1423,1429-1441`）完全等价。
2. **R1 阻塞 #2 已解决（`store_flush_impl` 前置异常返回 rejected `Promise`）**：
   - `store_flush_impl`（L1563–1582）将 `store_live_entry_for`、`carrier` 读取与 `collect_session_callbacks` 包裹在 `try/catch` 中并返回 `promise_reject(pre_err)`，与上游 `async flush()`（`index.ts:1425-1428`、`scoped.spec.ts:171,188`）一致。
3. **顺带修复的 R1 非阻塞 #1/#2**：
   - `store_prepare_impl`（L1393–1420）：改用 `is_seeded_v = JsVal.of_bool(false)`，仅在 `!is_nullable(m_sd.share())` 时覆盖，精确匹配 `meta?.isSeeded ?? false`。
   - `preparation.at:40`：由 `rel.tag() != TAG_UNDEFINED` 改为 `!is_nullable(rel.share())`。

## 已核验通过项

- **逐行语义审计（`preparation.at` / `index.at` vs 固定 RC5 `preparation.ts` / `index.ts`）**：
  - `preparation.at` 幂等 `dispose()`、先置 `released = true` 再调 `release`、可空 `options` 默认 `{}`。
  - `adopt_session_event`、`snapshot_session_event`、`append_plugin_record`、`plugin_record_of`、`is_plugin_record_type` 语法与冻结语义一致。
  - 头/种子校验（`validate_session_header`、`validate_restored_session_header`、`snapshot_session_header`、`assert_message_event_shape`、`session/end-seed`、`inheritedEventCount`、`firstLiveSeq`）。
  - `SurfaceManager` / `ToolHistoryProjection` 平行 ID 注册表：全部 9 处 `surf_take` 与 1 处 `th_take` 均成对 `surf_put` / `th_put`，抛出路径先放回再重抛。
  - `Session.append`、`session_append_batch`、`session_commit`、`SessionStore.create` 回滚、`ctx_root_id_of`（核验 `vendor/cordis/src/runtime.at:4010` 设置 `_root_id`）、`SessionForkError` 错误码与 `_forkBoundary`。
- **纯净度与仓库卫生**：`packages/core/session/` 零 `.rs`、零 `use.rs`、零 `extern "C"`、`src/*.at` 与 `session_index.spec.at` 零非桶跨包导入；`SessionCallable` 仅 2 字段（`pub op Str`、`pub state JsVal`）；全部 8 项受检文件 LF-only（`0` CRLF）；`wt-guard: clean`。
- **锁文件、映射、探针与测试**：`upstream/dsh.lock` `[leaves."052"]` `scc_deferred_sources = []`，5 个 blob 哈希与 `git ls-tree` 精确一致；`index.toml` 68/68 顶层 `fn` 完整映射（`missing_in_map: []`、`extra_helpers: []`），4 条 `[[tests]]` 标题全部存在于 `session.spec.ts`；`PLAN_SPECS["052"]`（15 份上游单测，`475/475`）一致。
- **R2 独立运行命令结果（`a3e5aa7`）**：
  - `wt-guard.ps1`：`wt-guard: clean — D:\autostack\.wt\musk-052\auto-musk 下无任何 reparse point`
  - `check-source 052`：`check-source PASS plan=052 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=12 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-052-sjupznkq`（exit 0）
  - `compare 052`：`compare PASS plan=052 vitest=475/475 auto_cases=4 traces=8 bin_sha256=a025aab669b994e2 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-052-cuhy5c6u`（exit 0）

## 非阻塞观察（`non_blocking_findings: 7`）

1. `packages/core/session/src/preparation.at:11`：`const TAG_UNDEFINED int = 0` 在 L40 改用 `!is_nullable(rel.share())` 后已无引用。
2. `packages/core/session/src/index.at:262-276`：`is_absolute_path` 无条件使用 Win32 语义（`path.win32.isAbsolute`）。
3. `packages/core/session/src/index.at:677`：`assert_session_event_envelope` 仅检查自有可枚举键（上游使用 `for (const key in event)`）。
4. `packages/core/session/src/index.at:634-636`：`assert_current_llm_shape` 在缺失 `data.header` 时抛 `Error('...lacks provider/model')` 而非上游 `TypeError`。
5. `packages/core/session/src/index.at:1682-1692`：`sess_snapshot_events` / `sess_own_events` 调用 `deep_freeze` 而非浅 `Object.freeze`。
6. `packages/core/session/src/index.at:2043-2065`：`SessionStore.create` 省略可选 `ctx.inject(['typert'], ...)` 注册（`dsh_typert_protocol` 在锁中为 type-only）。
7. `session_core.spec.at` / `session_surface.spec.at` 含前期历史子模块导入（`src/*.at` 与 `session_index.spec.at` 保持全桶导入）；另 `surf_alloc`/`th_alloc` 在 `build_session_object` 校验失败抛出时会保留句柄（Auto 无 GC 终结器）。
