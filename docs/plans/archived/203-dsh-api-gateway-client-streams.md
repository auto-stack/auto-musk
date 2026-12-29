# PLAN-203 · `@deepseek-ai/dsh-api-gateway` 客户端流复用、快照与日志流状态机（第 3/4 片，10/12 文件）

> 状态：已完成并归档（2026-12-29） · 实现提交 `29bb8ab` · 复审 `VERDICT: PASS`（0 阻塞 / 3 非阻塞） · 报告见 [203-dsh-api-gateway-client-streams.md](../../reports/203-dsh-api-gateway-client-streams.md) · 复审见 [203-dsh-api-gateway-client-streams.md](../../reviews/203-dsh-api-gateway-client-streams.md)
> 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-api-gateway`（第 3/4 片，10/12 源文件；剩余 2 份 `src/client/{remote-events,index}.ts` 推迟至 `PLAN-204` 收官）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 范围

- `packages/api/gateway/src/client/stream_client.at` ← `packages/api/gateway/src/client/stream-client.ts`（blob `0ada6c4055905b38b56a417c50643ae3ad2b3a14`）
- `packages/api/gateway/src/client/remote_stream.at` ← `packages/api/gateway/src/client/remote-stream.ts`（blob `00b398afd71d33941c63dead6a799887b7e63b99`）
- `packages/api/gateway/src/client/snapshot_stream.at` ← `packages/api/gateway/src/client/snapshot-stream.ts`（blob `bc822b28c99738d7fa2c0db4f492e31c01d52b26`）
- `packages/api/gateway/src/client/journal_stream.at` ← `packages/api/gateway/src/client/journal-stream.ts`（blob `ab013abdf3555f61e11f6a9c12c76f9996fa7a4c`）
- 映射：`upstream/maps/packages/api/gateway/src/client/{stream-client,remote-stream,snapshot-stream,journal-stream}.toml`
- 探针：`tools/dsh/probes/dsh-api-gateway-client-streams{,-types}.ts`
- Auto 规范：`packages/api/gateway/tests/dsh_api_gateway_client_streams.spec.at`
- 单测：`tests/test_dsh_203_api_gateway_client_streams.py`
- `scc_deferred_sources`（交接 `PLAN-204`）：`src/client/remote-events.ts`、`src/client/index.ts`

## 验收契约

1. [x] `python -B tools/dsh/verify.py check-source 203` PASS（`manifests=397 vendor=9 symbols=13`）。
2. [x] `packages/api/gateway/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
3. [x] 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. [x] 5 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. [x] `python -B tools/dsh/verify.py compare 203` PASS（`vitest=50/50 auto_cases=4 traces=8 bin_sha256=ef1b35884f46a003`）。
6. [x] 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`）。
7. [ ] `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
