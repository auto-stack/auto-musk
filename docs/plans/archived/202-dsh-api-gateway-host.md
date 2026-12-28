# PLAN-202 · `@deepseek-ai/dsh-api-gateway` 宿主分发网关与远程事件中继（第 2/3 片，6/12 文件）

> 状态：已完成并归档（2026-12-29） · 实现 `5514839` + `a0a163e` · [交付报告](../../reports/202-dsh-api-gateway-host.md) · [独立复审](../../reviews/202-dsh-api-gateway-host.md)
> 上游锚点：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-api-gateway`（第 2/3 片，6/12 源文件；剩余 6 份 `src/client/*.ts` 推迟至 `PLAN-203`）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 范围

- `packages/api/gateway/src/index.at` ← `packages/api/gateway/src/index.ts`（blob `4fe265267150df673730388e92a8cf0f55489c19`）
- `packages/api/gateway/pac.at`（新增 `util_crypto` 依赖以复用 `random_uuid`）
- 映射：`upstream/maps/packages/api/gateway/src/index.toml`
- 探针：`tools/dsh/probes/dsh-api-gateway-host{,-types}.ts`
- Auto 规范：`packages/api/gateway/tests/dsh_api_gateway_host.spec.at`
- 单测：`tests/test_dsh_202_api_gateway_host.py`
- `scc_deferred_sources`（交接 `PLAN-203`）：`src/client/{index,journal-stream,remote-events,remote-stream,snapshot-stream,stream-client}.ts`

## 验收契约（已全部通过）

1. `python -B tools/dsh/verify.py check-source 202` PASS（`manifests=397 vendor=9 symbols=17`）。
2. `packages/api/gateway/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 5 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 202` PASS（5 份上游宿主 Vitest `171/171`，且 4 条 Auto/TS 轨迹逐字节等价，`bin_sha256=e6bc8d123dc08cad`）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 5`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
