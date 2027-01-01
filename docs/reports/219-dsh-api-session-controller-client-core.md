# 交付报告 — PLAN-219 (`@deepseek-ai/dsh-api-session-controller` Client Core，15/40，累计 31/40)

- **范围**：移植 `@deepseek-ai/dsh-api-session-controller` 客户端核心层 15/40 文件（累计 31/40；余下 9 份 `client/sessions/{session,manager,service}.ts`、`client/index.ts`、`agent.ts`、`commands.ts`、`list.ts`、`skill-catalog.ts`、`index.ts` 列入 `scc_deferred_sources`）：
  - `client/contract/{events,session,sessions,snapshot}.ts`
  - `client/{ordered-baseline,scope,session-wire-event,time-zone,transport}.ts`
  - `client/sessions/{history-records,lineage,notifier,projection-store,remotes,assistant-stream}.ts`
- **上游基线**：`D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **依赖变更**：`packages/api/session-controller/pac.at` 新增 `dsh_client_store`、`dsh_api_gateway`。
- **宿主接缝记录**：
  - `client/time-zone.toml`：`set_client_time_zone_resolver`（默认 `"UTC"`）
  - `client/sessions/notifier.toml`：`set_notifier_raf`（未注入回退微任务）
  - `client/sessions/lineage.toml`：`set_lineage_warn_hook`（默认静默）
- **类型探针说明**：`tools/dsh/probes/dsh-api-session-controller-client-core-types.ts` 参照 `PLAN-216` 对 12 个无生成声明依赖的核心模块 + `ClientRemote` + 共享 `types.ts` 执行严格 `exactOptionalPropertyTypes: true` 校验（`transport.ts` 依赖未生成的 `lib/typert.remote-client.d.ts`、`remotes.ts` 依赖 `transport.ts`、`contract/sessions.ts` 依赖 `PLAN-220` 文件）。

## 验证结果

- `check-source 219`：`PASS`（`manifests=397 vendor=9 symbols=65`）
- `compare 219`：`PASS`（Vitest `309/309` 覆盖 9 份客户端 spec，12 模块 TS 类型探针 `PASS`，`auto_cases=4 traces=8` 逐字节一致，`bin_sha256=acf0fc2ef307b2e5`）
- 变异击杀：`8/8` 唯一锚点逻辑变异均被 `"TS vs Auto divergence"` 击杀（第 6 条 `projection_store_skip_seq_monotonic` 补录 `seed()` 前 `midToString`/`midToStringSeq` 后复跑击杀，第 7/8 条同步复跑击杀）
  - 完整 `unittest` 首轮 `task-7675`：`test_01`/`test_02`/`test_04` `ok`（`2572.834s`），变异 #1–#5 击杀，#6 存活；修复探针后 `task-7684` 重跑 `compare 219` `PASS` 与 #6/#7/#8 全部击杀。
- 独立复审：Round 2 `VERDICT: PASS`（`blocking_findings: 0`），见 [219 复审](../reviews/219-dsh-api-session-controller-client-core.md)。
- 约束：纯 Auto（0 `.rs`、0 FFI、0 CRLF、0 `use.rs` / `extern "C"` / `prop_own_value`）。

## 关键实现与修复摘要

- `contract/events.at`：绳索（`leaf`/`concat`）与显式栈 `materialize`、`EvSnapHandler` 惰性只读 `entries` 缓存、`settleAssistant` 过滤与排序及 `entry` 键省略、订阅去重与错误隔离。
- `ordered_baseline.at`：`js_same_value_zero` Map/Set 与 `ob_strict_eq`（`NaN !== NaN`、`+0 === -0`）`findIndex`。
- `scope.at`：单例 `kScope` 符号（`List<JsVal>` `.share().as_sym()`）与 `Context.filter` 代际隔离。
- `session_wire_event.at`：严格 `TAG_OBJECT` 守卫（拒绝函数/数组/原始值/null/undefined）、7 键白名单、安全整数与 `-0` 拒绝、接入 `dsh_session.surface` 校验。
- `sessions/projection_store.at`：原型键安全成对数组映射、三阶段 `seed`、`values()` 冻结缓存与稳定 `faceOf`。
- `sessions/assistant_stream.at`：IEEE-754 `f64` 瞬态 `seq` 公式、暂存/结算/保留至 `step/end`、`interrupted`/`abandoned`/`rebaseline`。
- `client/transport.at`：`ev_compare` 返回 `JsVal.of_int(-1/0/1)`、`createSessionControlStream`、惰性 `follow` 生成器、修订缺口 `RemoteStreamCarrierError`、同步 `inner.next()` 抛错遵循 `for await` 语义不调 `tr_close_inner`。

## Rebase 映射

因 `main` 先后前进至 `7ca94a3`（`PLAN-258`）与 `7a5711c`（`PLAN-259`），合入前执行 `git rebase main` 并以 `git range-diff` 核验逐提交等价（`upstream/dsh.lock` 与 `tools/dsh/verify.py` 均基于 `main` 无损重建）：

- `f7dce17` → `e1b17cd` → `04405f4`（`feat(dsh): port @deepseek-ai/dsh-api-session-controller client core (PLAN-219, 15/40)`）
- `d910241` → `e043638` → `989e197`（`fix(dsh): address PLAN-219 review findings (B1 TAG_FUNC, NB2/NB4/NB5)`）
- `e418855` → `6543e45` / `637f4b2` → `da2a8dc`（`docs(plan-219): archive review, report, and roadmap`，随后 amend 写入本映射）
