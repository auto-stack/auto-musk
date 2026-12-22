# PLAN-077 · `@deepseek-ai/dsh-session-title` 日志驱动会话标题服务与规范化（整包闭合 4/4）

- **状态**：已完成
- **包名**：`@deepseek-ai/dsh-session-title`（闭合 `4/4` 源文件；`scc_deferred_sources = []`；解锁 47 个下游包；零 `node:*` 导入）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-034`, `PLAN-036`, `PLAN-048`, `PLAN-052`, `PLAN-053`, `PLAN-056`
- **worktree / 分支**：`D:/autostack/.wt/musk-077/auto-musk` / `plan-077-dev`

## 目标源文件

1. `packages/session/session-title/src/types.ts`（blob `be3c4aa7db7b38c2cb84dedefa4439f9ad64b4d3`）→ `packages/session/session-title/src/types.at`
2. `packages/session/session-title/src/normalize.ts`（blob `2891765704bd27f1be560c9d1c4990f17ebf5d43`）→ `packages/session/session-title/src/normalize.at`
3. `packages/session/session-title/src/client.ts`（blob `9a084f815aea0d3420f5c1b403b66868a008cc07`）→ `packages/session/session-title/src/client.at`
4. `packages/session/session-title/src/index.ts`（blob `c80ae7e830b4c5ce2c1bd977c776763cedf5abd9`）→ `packages/session/session-title/src/index.at`

上游包清单：`packages/session/session-title/package.json`（blob `8875d80336f1364cdf6426e4a3f1fde648caaa69`）。

## 冻结上游规格（Vitest）

- `packages/session/session-title/tests/session-title.spec.ts`（blob `43d439bb063ab537756306369d950158a2d345bb`）
- `packages/session/session-title/tests/initialization.spec.ts`（blob `4bb818179978e4830a93ed5bcd6ee5e9dc4e17d6`）
- `packages/session/session-title/tests/persistence.spec.ts`（blob `4edfdd55795e6837e0923a5d530952dc5471cb68`）
- `packages/session/session-title/tests/projection.spec.ts`（blob `aa3973912025efe18758db48fc39cd53aca8faea`）
- `packages/session/session-title/tests/provider.spec.ts`（blob `f77a844f192aad1005b5b79b1026eccf937e7abb`）
- `packages/session/session-title/tests/rename.spec.ts`（blob `184c03df88b59fe96ab51c992abee69295e2c598`）
- `packages/session/session-title/tests/service-contracts.spec.ts`（blob `644b6074f979f0524a67fa4c67356253ab9804d8`）
- 精确预期用例数：`57/57` 通过（`0` pending，7 份规格在 Win32 全绿）。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 077 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 077 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖 `index.ts` 与 `normalize.ts`）。
3. `python -B -m unittest tests/test_dsh_077_session_title.py -v` 全绿（含 2 负控 + 5 语义变异）。
4. 跨期回归（`076`, `075`, `056`, `027`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"` / 零 `prop_own_value` / 零 `[gaps]`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable`/`JsProxyHandler <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `normalize.at` 采用 6 阶段确定性状态机依次剥离 OSC/CSI/ESC/控制字符/方向控制字符并归并空白，严格按 Unicode 标量 UTF-8 字节预算截断。
- `index.at` 复用 `dsh_timeout.index.{create_abort_controller,abort_signal_any}`、`util_values.index.{deep_freeze,assert_never}`、`dsh_llm.index.is_agent_loop_request`、`dsh_session.index.session_seq`、`cordis.index.{Service,FiberState}`，完整实现 `SessionTitleService` 生命周期、两项投影注册、回退去重、重命名固定、显式刷新解钉、提供方注册/自动调度/结果校验/取消竞速与收敛销毁。
