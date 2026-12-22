# PLAN-080 · `@deepseek-ai/dsh-credentials` 凭证引用/记录接缝与隔离通知（整包闭合 2/2）

- **状态**：进行中
- **包名**：`@deepseek-ai/dsh-credentials`（闭合 `2/2` 源文件；`scc_deferred_sources = []`；解锁 38 个下游包；零 `node:*` 导入）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-034`
- **worktree / 分支**：`D:/autostack/.wt/musk-080/auto-musk` / `plan-080-dev`

## 目标源文件

1. `packages/credentials/credentials/src/types.ts`（blob `8bd191815a6aaaf7d553ce24c3ebf302efadd7e9`）→ `packages/credentials/credentials/src/types.at`
2. `packages/credentials/credentials/src/index.ts`（blob `8f6054a3273105ad1adbe2c230a61ac8388a1927`）→ `packages/credentials/credentials/src/index.at`

上游包清单：`packages/credentials/credentials/package.json`（blob `dbc7a508b18886602980a526f0c0c9591a01cc2f`）。

## 冻结上游规格（Vitest）

- `packages/credentials/credentials/tests/credentials.spec.ts`（blob `17ef2b34965db7b61baca593809dcb790d1c6aef`）
- 精确预期用例数：`8/8` 通过（`0` pending）。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 080 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 080 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（`vitest=8/8`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖 `index.ts`）。
3. `python -B -m unittest tests/test_dsh_080_credentials.py -v` 全绿（含 2 负控 + 5 语义变异）。
4. 跨期回归（`079`, `034`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"` / 零 `prop_own_value` / 零 `[gaps]`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `index.at` 精确镜像 `REF_PATTERN`（`/^[A-Za-z_][A-Za-z0-9_]*$/`）、`KEY_SEGMENT_PATTERN`（`/^[a-z][a-z0-9-]*$/`）、全部 7 个键/引用函数（含精确 `TypeError` 诊断文案），以及抽象服务 `CredentialProvider`（`notifyUpdated`/`notifyRecordUpdated` 经 `ctx.events.dispatch('emit', ...)` 隔离同步异常与异步拒绝并记录告警）。
