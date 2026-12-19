# PLAN-054 · `@deepseek-ai/dsh-session-persistence` 持久会话存储抽象、错误契约与存储校验

- **状态**：进行中
- **包名**：`@deepseek-ai/dsh-session-persistence`（`5/5` 源文件）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-034`, `PLAN-036`, `PLAN-050`, `PLAN-051`, `PLAN-052`
- **worktree / 分支**：`D:/autostack/.wt/musk-054/auto-musk` / `plan-054-dev`

## 目标源文件

1. `packages/session/session-persistence/src/revision.ts`（15L，blob `cb037ffafcd8affe250c7f8fb3792237ab0f804b`）
2. `packages/session/session-persistence/src/errors.ts`（126L，blob `cf4acd60ccd43612c18d825cb77b9116777c9f48`）
3. `packages/session/session-persistence/src/handle.ts`（106L，blob `b6a194c87d14b787df55452e50f0008b3f56337a`）
4. `packages/session/session-persistence/src/storage-contract.ts`（143L，blob `172a59a25829235d117ef767296a8e244f721ce3`）
5. `packages/session/session-persistence/src/index.ts`（195L，blob `951c60b31f2254d7950a3c3a450e4c0ffbc5efcc`）

## 冻结上游规格（Vitest）

- `packages/session/session-persistence/tests/storage-contract.spec.ts`（blob `2f34cd384f60217e4b4c5be44a03bc882445a0bb`）

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 054 --repo D:/github/deepseek-harness` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 054 --repo D:/github/deepseek-harness` 通过（`vitest=18/18`, `vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_054_session_persistence.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. 跨期回归（`compare 053`、`compare 052`、`compare 050`、`compare 027`、`tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与已知边界说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经桶入口 `<pkg>.index.*` 导入。
- 严格采用 `vendor/cosmokit/src/misc.at` 精确标签常量（`TAG_FLOAT = 13`、`TAG_POS_INF = 14`、`TAG_NEG_INF = 15`）。
- `PLAN_SPECS["054"].ts_typeprobe_exact_optional = False`：与 `PLAN_SPECS["046"]`–`["053"]` 一致（传递引入 `vendor/cordis` / `vendor/schemastery`）。
- `validateStoredEvents` 对 `events` 原地 `adopt_session_event` 并返回同一数组引用；遇未知非 `ignorable` 类型或已废弃 `request/header` `"fallback"` 原因抛 `SessionFormatUnsupportedError`（携带可选 `(raw log: <path>)` 后缀与 `.location`），其他校验异常包装为带 `cause` 的 `SessionPersistenceCorruptionError`。
