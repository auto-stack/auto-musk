# PLAN-206 · `@deepseek-ai/dsh-api-settings-controller` 设置与凭证远程控制器（**整包闭合 3/3**）

> 状态：实施中（2026-12-29） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-api-settings-controller`（全量 3 份源文件；`scc_deferred_sources = []`，**整包闭合 3/3**）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 范围

- `packages/api/settings-controller/src/types.at` ← `packages/api/settings-controller/src/types.ts`（blob `3d11c6ab0c96b60cf3112a17df513399a9ddfe10`）
- `packages/api/settings-controller/src/credentials.at` ← `packages/api/settings-controller/src/credentials.ts`（blob `038239ab49bab000825db5745c52c4d028a05f7a`）
- `packages/api/settings-controller/src/index.at` ← `packages/api/settings-controller/src/index.ts`（blob `34aebd87a516db73247d424248fb88facf19b8fd`）
- 映射：`upstream/maps/packages/api/settings-controller/src/{types,credentials,index}.toml`
- 探针：`tools/dsh/probes/dsh-api-settings-controller{,-types}.ts`
- Auto 规范：`packages/api/settings-controller/tests/dsh_api_settings_controller.spec.at`
- 单测：`tests/test_dsh_206_api_settings_controller.py`
- `scc_deferred_sources`：`[]`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 206` PASS（manifest、3 份 blob、symbol maps）。
2. `packages/api/settings-controller/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 6 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 206` PASS（`settings-controller.host.spec.ts` + `credentials-controller.host.spec.ts` 18/18 Vitest 全绿，4 条 Auto/TS 轨迹逐字节等价）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
