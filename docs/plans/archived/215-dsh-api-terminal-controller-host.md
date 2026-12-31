# PLAN-215 · `@deepseek-ai/dsh-api-terminal-controller` Host 终端、Agent 句柄与控制器服务（第 2/3 片，闭合 Host 8/16 文件）

> 状态：已完成并归档（2026-12-31，Round 2 `VERDICT: PASS`，`blocking_findings: 0`） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-api-terminal-controller`（Host 剩余 `src/{agent,terminal,index}.ts`，闭合 Host 8/16；余下 8 份 `src/client/*.ts` 留作 `scc_deferred_sources` 交接 `PLAN-216`）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 范围

- `packages/api/terminal-controller/pac.at`（新增 `util_crypto`；同步更新 `verify.py` 中 `"214"` 的 `auto_pac_deps`）
- `packages/api/terminal-controller/src/{agent,terminal,index}.at`
- 映射：`upstream/maps/packages/api/terminal-controller/src/{agent,terminal,index}.toml`
- 探针：`tools/dsh/probes/dsh-api-terminal-controller-host{,-types}.ts`
- Auto 规范：`packages/api/terminal-controller/tests/dsh_api_terminal_controller_host.spec.at`
- 单测：`tests/test_dsh_215_api_terminal_controller_host.py`
- 上游测试 spec：`terminal.spec.ts`、`controller.spec.ts`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 214` 与 `check-source 215` 均 PASS。
2. `packages/api/terminal-controller/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 8 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 215` PASS（`terminal.spec.ts` 与 `controller.spec.ts` Vitest 全绿，4 用例 / 8 轨迹 Auto/TS 逐字节等价，TS 类型探针 PASS）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
