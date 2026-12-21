# PLAN-075 · `@deepseek-ai/dsh-workspace` 工作区实体注册表、路径规范化与持久恢复（整包闭合 5/5）

- **状态**：已完成
- **包名**：`@deepseek-ai/dsh-workspace`（闭合 `5/5` 源文件；`scc_deferred_sources = []`；解锁 168 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-034`, `PLAN-043`, `PLAN-044`, `PLAN-052`, `PLAN-054`, `PLAN-068`, `PLAN-071`
- **交付与复审**：[交付报告](../../reports/075-dsh-workspace.md) · [独立复审](../../reviews/075-dsh-workspace.md)（R1 `FAIL` → `5261704` → R2 `VERDICT: PASS`, `blocking_findings: 0`）
- **worktree / 分支**：`D:/autostack/.wt/musk-075/auto-musk` / `plan-075-dev`

## 目标源文件

1. `packages/workspace/workspace/src/paths.ts`（blob `9d660471aa322126bb9cfd2d637ac88bb8d69a3c`）→ `packages/workspace/workspace/src/paths.at`
2. `packages/workspace/workspace/src/types.ts`（blob `1b09bef969b0c90aabbd4d1a1091371b6a0e76e1`）→ `packages/workspace/workspace/src/types.at`
3. `packages/workspace/workspace/src/spec.ts`（blob `9bd792258ae984bc48fefb5c6872846d0aede512`）→ `packages/workspace/workspace/src/workspace_spec.at`（`spec` 为 Auto 保留关键字，按仓内 `PLAN-071` 惯例重命名）
4. `packages/workspace/workspace/src/entity.ts`（blob `0d687e8c94c9af2a10e979a42f8912550ab71baa`）→ `packages/workspace/workspace/src/entity.at`
5. `packages/workspace/workspace/src/index.ts`（blob `825cb0491ae645f66c3bbcc888545066f67c0564`）→ `packages/workspace/workspace/src/index.at`

上游包清单：`packages/workspace/workspace/package.json`（blob `9e25efafa723b27a67b10bd103011eca0df56c6d`）。

## 冻结上游规格（Vitest）

- `packages/workspace/workspace/tests/workspace.spec.ts`（blob `7c0a9e99e7b5091443ad11d5cc0562a53f8dcee8`）
- 精确预期用例数：`84` 总用例；Win32 平台因 3 条原始 `symlink()` 用例触发 `EPERM` 按 `PLAN-065` 惯例通过 `vitest_exclude_names` 排除（`81` 通过 / `3` pending），非 Win32 平台全量 `84/84` 通过（`0` pending）：
  1. `bootstraps once from list headers only, in workspace/session createdAt order`（L216）
  2. `creates newest-first and idempotently reuses a canonical path without retitling`（L387）
  3. `titles the Workspace after the requested directory when that path is a symlink`（L1498）
  上述符号链接场景由双端 probe（TS Win32 使用 `'junction'`，Auto 使用宿主 VFS symlink）完整覆盖。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 075 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 075 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖全部 4 份运行时 `.ts`）。
3. `python -B -m unittest tests/test_dsh_075_workspace.py -v` 全绿（含 2 负控 + 4 语义变异）。
4. 跨期回归（`074`, `073`, `071`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"` / 零 `prop_own_value`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable`/`JsProxyHandler <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `paths.at` 对 `node:fs/promises`（`realpath` / `stat` / `mkdir`）采用纯 Auto 可注入宿主 VFS 抽象（无原生绑定），并在 `upstream/maps/packages/workspace/workspace/src/paths.toml` 的 `[gaps]` 中显式记录。
- `entity.at` 与 `index.at` 通过 `cordis.index.create_proxy` 暴露实时只读 `path`/`title`/`createdAt`/`updatedAt`/`sessionIds`/`archivedSessionIds`/`pinnedSessionIds` 属性，与上游 getter 语义一致。
