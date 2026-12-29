# PLAN-204 · `@deepseek-ai/dsh-api-gateway` 客户端远程事件转发与客户端入口（第 4/4 片，**整包闭合 12/12**）

> 状态：已完成并归档（2026-12-29） · 实现提交 `d56c736` · 复审 `VERDICT: PASS`（0 阻塞 / 8 非阻塞） · 报告见 [204-dsh-api-gateway-client.md](../../reports/204-dsh-api-gateway-client.md) · 复审见 [204-dsh-api-gateway-client.md](../../reviews/204-dsh-api-gateway-client.md)
> 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-api-gateway`（第 4/4 片，最后 2 份源文件；`scc_deferred_sources = []`，**整包闭合 12/12**）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 范围

- `packages/api/gateway/src/client/remote_events.at` ← `packages/api/gateway/src/client/remote-events.ts`（blob `8e5b1c22cac5f5576f3b1426d185204b2e20ada4`）
- `packages/api/gateway/src/client/index.at` ← `packages/api/gateway/src/client/index.ts`（blob `f0d2400dc8675230fdef55ca6da53dffdd4434f0`）
- 映射：`upstream/maps/packages/api/gateway/src/client/{remote-events,index}.toml`
- 探针：`tools/dsh/probes/dsh-api-gateway-client{,-types}.ts`
- Auto 规范：`packages/api/gateway/tests/dsh_api_gateway_client.spec.at`
- 单测：`tests/test_dsh_204_api_gateway_client.py`
- `scc_deferred_sources`：`[]`（收官 `@deepseek-ai/dsh-api-gateway` 12/12）

## 验收契约

1. [x] `python -B tools/dsh/verify.py check-source 204` PASS（`manifests=397 vendor=9 symbols=9`；`201–203` 同步 `PASS`）。
2. [x] `packages/api/gateway/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
3. [x] 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. [x] 5 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. [x] `python -B tools/dsh/verify.py compare 204` PASS（`vitest=138/138 auto_cases=4 traces=8 bin_sha256=89ae11905c6b1798`）。
6. [x] 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 8`）。
7. [x] `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
