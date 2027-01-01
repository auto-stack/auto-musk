# PLAN-224 独立只读复审报告：`@deepseek-ai/dsh-session-query` Batch 2（12/12 整包闭合）

- **结论**: `VERDICT: PASS`
- **blocking_findings**: `0`
- **复审范围**: `D:/autostack/.wt/musk-224/auto-musk` 对比冻结上游 `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb`
- **复审子代理**: `f14ac3d4-9611-4f2d-942a-5b9d4b620543`（严格只读）

## 核查结果

- **上游与整包闭合（12/12）**: 全部 12 份上游 `src/*.ts` 均有对应 `src/*.at`；`upstream/dsh.lock` `[leaves."224"]` 声明 `scc_deferred_sources = []`、`depends_on = ["022", "027", "052", "077", "222", "223"]`，全部 6 个 blob SHA 与上游 `rev-parse` 一致。
- **符号表与校验规范**: `upstream/maps/packages/session-query/session-query/src/{corpus,observation,index}.toml` 均声明 `rust_ffi = false`、`status = "ported"`；`tools/dsh/verify.py` `PLAN_SPECS["224"]` 与锁文件、探针、4 用例双端校验一致（`exactOptionalPropertyTypes: true`，`vitest=74`）。
- **纯 Auto 卫生性**: 零 `.rs`、零 `extern "C"` / `use.rs` / `prop_own_value` / `use_rs`、零 CRLF、零 symlink/junction/reparse point，未触碰无关计划及 `PLAN-250+`。
- **语义对齐**:
  - `corpus.at`: `inject(['sessionPersistence'])` 与过期 disposer `same_ref` 围栏、`listSessions`（live 优先、深克隆 header、兼容性校验、可选 `formatStatus`、时间降序）、`load`（live 快路径、持久化查询、重查 attach、header 校验与深克隆）、`projectMany`（首次去重、并发限流、settled 顺序、abort 传播及全部错误码映射）。
  - `observation.at`: `(persistenceIdentity, revision)` 键 LRU 缓存与 `refs > 0` 固定、`evictPastCapacity`、`retain()` / `Symbol.dispose` 幂等及 disposed 围栏、`seed.freeze()`、`LiveObsHandler` 惰性 `events` proxy getter 跨租约复用、`inspect()` 异常/正常双路径释放、`projectionMode: 'all' | 'none'`、`sessions.prepare` 失败 live 重试。
  - `index.at`: 配置校验（`readWindowMax`、`persistedReadConcurrency`、`preparedSessionCacheSize`）、`Service.construct(inst, ctx, 'sessionQuery')` 与 `inject = ['sessions']` / `provide = 'sessionQuery'`、全部 14 个方法、`readEvent` 窗口校验及单快照 `target` 引用共享、abort 校验及公开再导出。
- **变异测试**: `tests/test_dsh_224_session_query.py` 全部 8 项变异锚点唯一（`count=1`），语义有效且严格断言 `"TS vs Auto divergence"`。
- **探针**: `tools/dsh/probes/dsh-session-query{,-types}.ts` 与 `dsh_session_query.spec.at` 跨 4 用例 / 8 轨迹一致。

## 阻塞项

无。

## 非阻塞备注

1. `observation.at:710` — `inspect_run` 调用 `ob_throw_if_aborted(sig)`（抛 `SESSION_QUERY_ABORTED`），上游 `observation.ts:102` 调用 `signal?.throwIfAborted()`（抛 `signal.reason`）；预取消信号在两端的 `acquire()` 均提前捕获。
2. `index.at:588-599` — `EngineCtorCb`（`js_session_query_engine_ctor()`）未调用 `Service.construct`；通过 `create_session_query_engine` 构造时不受影响。
3. `observation.at:237-261` — `ob_same_val` 数值比较在 `if ta != tb` 内，两个不同 `TAG_FLOAT` 引用若同值将退回 `same_ref`。
4. `observation.at:738-740` — `create_session_observation_reader` 将 `cache_capacity <= 0` 归一化为默认值（`SessionQueryEngine` 会先拒绝 `< 1`）。
5. `corpus.at:159-183` — `cp_compare_str` 按 UTF-16 码元比较而非 `localeCompare`（ASCII ID 等价）。
6. `corpus.at` — `listSessions` / `projectMany` 使用普通 JS 对象（读路径已用 `has_own` 保护）而非 ES `Map` / `Set`。
7. `index.at:88-100, 515` — `sq_is_int` 采用安全整数范围；`read_event_after` 未在 `sq_to_int(seq_v)` 前检查 `sq_is_int(seq_v)`。
8. `index.at:421, 448, 495` — `trace_session_after` / `trace_event_after` / `read_event_after` 直接调用 `signal.throwIfAborted()`，未带 `cp_throw_if_aborted` 中的 `signal.reason` 回退。
9. `docs/plans/224-dsh-session-query-full.md:8` — 原 `Depends On` 漏列 `027`，已在归档时补齐为 `022, 027, 052, 077, 222, 223`。
10. `plan-224-dev` 基于 `5e08fb0`（`PLAN-223`），合回前需 `git rebase main`（`main` 已前移至 `13e5775` / `PLAN-265`）。
