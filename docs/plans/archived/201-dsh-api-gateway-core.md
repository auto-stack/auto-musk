# PLAN-201 · `@deepseek-ai/dsh-api-gateway` 协议底座与流服务端（第 1/3 片，5/12 文件）

> 状态：已完成并归档（2026-12-28） · 实现 `2f6affc` · [交付报告](../../reports/201-dsh-api-gateway-core.md) · [独立复审](../../reviews/201-dsh-api-gateway-core.md)
> 上游锚点：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-api-gateway`（第 1/3 片，5/12 源文件；剩余 7 文件推迟至 `PLAN-202` / `PLAN-203`）
> 号段约定：Desktop 关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 范围

- `packages/api/gateway/src/remote_error_codes.at` ← `packages/api/gateway/src/remote-error-codes.ts`（blob `51d443dc08df44da483dd84d825e7076893264f3`）
- `packages/api/gateway/src/types.at` ← `packages/api/gateway/src/types.ts`（blob `b802aba061e40cf69139ad733fecad7a727bb555`）
- `packages/api/gateway/src/access.at` ← `packages/api/gateway/src/access.ts`（blob `f68079c47ec3c446fd0fa85a431532fc34b1c388`）
- `packages/api/gateway/src/stream_protocol.at` ← `packages/api/gateway/src/stream-protocol.ts`（blob `610fc077801d6970171ac38cf502c752d884f269`）
- `packages/api/gateway/src/stream_server.at` ← `packages/api/gateway/src/stream-server.ts`（blob `6f7d205e3efe586dfa2e2bdd5434bd83a8c36880`）
- 映射：`upstream/maps/packages/api/gateway/src/{remote-error-codes,types,access,stream-protocol,stream-server}.toml`
- 探针：`tools/dsh/probes/dsh-api-gateway-core{,-types}.ts`
- Auto 规范：`packages/api/gateway/tests/dsh_api_gateway_core.spec.at`
- 单测：`tests/test_dsh_201_api_gateway_core.py`
- `scc_deferred_sources`（交接 `PLAN-202` / `PLAN-203`）：`src/index.ts`、`src/client/{index,journal-stream,remote-events,remote-stream,snapshot-stream,stream-client}.ts`

## 验收契约（已全部通过）

1. `python -B tools/dsh/verify.py check-source 201` PASS（`manifests=397 vendor=9 symbols=32`）。
2. `packages/api/gateway/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 5 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 201` PASS（`vitest=54/54 auto_cases=4 traces=7 bin_sha256=88845200a18febc9`）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 2`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
