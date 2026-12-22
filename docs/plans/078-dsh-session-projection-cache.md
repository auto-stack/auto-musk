# PLAN-078 · `@deepseek-ai/dsh-session-projection-cache` 持久化投影缓存服务与领域模式（整包闭合 2/2）

- **状态**：进行中
- **包名**：`@deepseek-ai/dsh-session-projection-cache`（闭合 `2/2` 源文件；`scc_deferred_sources = []`；解锁 40 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-036`, `PLAN-052`, `PLAN-053`, `PLAN-068`, `PLAN-071`
- **worktree / 分支**：`D:/autostack/.wt/musk-078/auto-musk` / `plan-078-dev`

## 目标源文件

1. `packages/session/session-projection-cache/src/spec.ts`（blob `8da5b250bf60829b74694d8c7b49f846f4e36b61`）→ `packages/session/session-projection-cache/src/cache_spec.at`
2. `packages/session/session-projection-cache/src/index.ts`（blob `10119d26a3519d693e30e139efbc0fffe7be9637`）→ `packages/session/session-projection-cache/src/index.at`

上游包清单：`packages/session/session-projection-cache/package.json`（blob `6f26c4482e3eca81aa2bf078dd9a968f6e0dc6dc`）。

## 冻结上游规格（Vitest）

- `packages/session/session-projection-cache/tests/cache.spec.ts`（blob `a6078bf375bae227994dbeebaaa76954c4911437`）
- `packages/session/session-projection-cache/tests/fixtures.spec.ts`（blob `d20b9a8c73252c9c1ab5b1c73c2982179b20f197`）
- 精确预期用例数：`48/48` 通过（`0` pending：`cache.spec.ts` 31 + `fixtures.spec.ts` 17，在 Win32 全绿）。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 078 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 078 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖 `index.ts` 与 `spec.ts`）。
3. `python -B -m unittest tests/test_dsh_078_session_projection_cache.py -v` 全绿（含 2 负控 + 5 语义变异）。
4. 跨期回归（`077`, `075`, `071`, `053`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"` / 零 `prop_own_value`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `cache_spec.at` 遵循 `PLAN-075` `workspace_spec.at` 模式实现纯 Auto `parse`/`safeParse` 模式校验，直接复用 `util_values.index.is_json_value`、`dsh_session.index.{session_seq,session_log_offset}` 与 `dsh_storage_domain.index.{define_domain,domain_table}`，零克隆保留不透明键（如 `__proto__`/`constructor`）。
- `index.at` 完整对齐 `SessionProjectionCache` 生命周期、写入节流与三类必写点（`session/created`, `turn/end`, `session/disposed`）、`cachedSnapshot`/`cachedPredecessorTitle` 身份校验、`hydratePrepared` 容错回退与 `coldSnapshot` 失败软写回；宿主 `setTimeout`/`clearTimeout` 经纯 Auto 可注入定时器接缝抽象并登记于 `index.toml` `[gaps]`。
