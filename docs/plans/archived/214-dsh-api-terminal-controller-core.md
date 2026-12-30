# PLAN-214 · `@deepseek-ai/dsh-api-terminal-controller` Host 基础模块（第 1/3 片，5/16 文件）

> 状态：已完成并归档（2026-12-30） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 实现提交：`630e0c7` · 复审：[reviews/214](../reviews/214-dsh-api-terminal-controller-core.md)（Round 1 `PASS`，`blocking_findings: 0`） · 报告：[reports/214](../reports/214-dsh-api-terminal-controller-core.md)
> 上游包：`@deepseek-ai/dsh-api-terminal-controller`（Host 基础 5/16 源文件；余下 `src/{terminal,agent,index}.ts` 与 8 份 `src/client/*.ts` 留作 `scc_deferred_sources` 交接后续切片）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 范围

- `packages/api/terminal-controller/pac.at`
- `packages/api/terminal-controller/src/{types,screen,shells,stream,retention}.at`
- 映射：`upstream/maps/packages/api/terminal-controller/src/{types,screen,shells,stream,retention}.toml`
- 探针：`tools/dsh/probes/dsh-api-terminal-controller-core{,-types}.ts`
- Auto 规范：`packages/api/terminal-controller/tests/dsh_api_terminal_controller_core.spec.at`
- 单测：`tests/test_dsh_214_api_terminal_controller_core.py`
- 上游测试 spec：`retention.spec.ts`、`screen.spec.ts`、`stream.spec.ts`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 214` PASS。
2. `packages/api/terminal-controller/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 8 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 214` PASS（3 份上游 spec Vitest 全绿，4 用例 / 8 轨迹 Auto/TS 逐字节等价，TS 类型探针 PASS）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
