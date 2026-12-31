# PLAN-216 · `@deepseek-ai/dsh-api-terminal-controller` Client（第 3/3 片，8/16 文件，整包闭合 16/16）

> 状态：已完成并归档（2026-12-31，Round 2 `VERDICT: PASS`，`blocking_findings: 0`） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-api-terminal-controller`（Client 全部 8 份 `src/client/*.ts`，`scc_deferred_sources = []`，闭合整包 **16/16**）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 范围

- `packages/api/terminal-controller/pac.at`（新增 `dsh_api_gateway`、`dsh_client_store`；同步更新 `verify.py` `"214"`/`"215"` 的 `auto_pac_deps`）
- `packages/api/terminal-controller/src/client/{shell_preference,bindings,close_requests,retention,inventory,roster,model,index}.at`
- 映射：`upstream/maps/packages/api/terminal-controller/src/client/{shell-preference,bindings,close-requests,retention,inventory,roster,model,index}.toml`
- 探针：`tools/dsh/probes/dsh-api-terminal-controller-client{,-types}.ts`
- Auto 规范：`packages/api/terminal-controller/tests/dsh_api_terminal_controller_client.spec.at`
- 单测：`tests/test_dsh_216_api_terminal_controller_client.py`
- 上游 6 份测试 spec：`bindings.client.spec.ts`、`inventory.client.spec.ts`、`model.client.spec.ts`、`recovery.client.spec.ts`、`retention.client.spec.ts`、`roster.client.spec.ts`

## 验收契约

1. `check-source 214`、`check-source 215`、`check-source 216` 全部 PASS。
2. `packages/api/terminal-controller/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接。
3. 负向篡改（`source_blob`）被 `check-source 216` 拒绝。
4. 8 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀（`max_workers=1`）。
5. `compare 216` PASS（6 份 `*.client.spec.ts` Vitest 全绿，4 用例 / 8 轨迹 Auto/TS 逐字节等价，TS 类型探针 PASS）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
