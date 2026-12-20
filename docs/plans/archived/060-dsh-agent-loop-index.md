# PLAN-060 · `@deepseek-ai/dsh-agent-loop` 驱动循环 `ReactLoopAgent`、`AgentLoop` 服务与入口桶（第 2/2 片）

- **状态**：已完成（R2 独立复审 `VERDICT: PASS`，`blocking_findings: 0`，见 [复审](../reviews/060-dsh-agent-loop-index.md) · [交付报告](../reports/060-dsh-agent-loop-index.md)）
- **包名**：`@deepseek-ai/dsh-agent-loop`（闭合 `6/6` 源文件；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-034`, `PLAN-036`, `PLAN-043`, `PLAN-046`, `PLAN-047`, `PLAN-048`, `PLAN-049`, `PLAN-051`, `PLAN-052`, `PLAN-053`, `PLAN-054`, `PLAN-055`, `PLAN-056`, `PLAN-057`, `PLAN-058`, `PLAN-059`
- **worktree / 分支**：`D:/autostack/.wt/musk-060/auto-musk` / `plan-060-dev`

## 目标源文件

1. `packages/core/agent-loop/src/agent.ts`（715L，blob `7ec43dd1323edc6e2b488d7c9d35fdd2d323abbd`）→ `packages/core/agent-loop/src/agent.at`
2. `packages/core/agent-loop/src/index.ts`（789L，blob `bda53c3b56788393d9d0c433690a4404fd0e766f`）→ `packages/core/agent-loop/src/index.at`

附带最小内部增量：
- `packages/core/agent-loop/pac.at`：新增 Slice 2 依赖 `schemastery`, `dsh_brand`, `dsh_timeout`, `util_crypto`, `dsh_scope`, `dsh_session_persistence`, `dsh_system_prompt`, `dsh_tools`。
- `tools/dsh/verify.py`：为 `PLAN_SPECS["059"].auto_pac_deps` 补齐 `("dsh_session_persistence", "packages/session/session-persistence")`，保持 `compare 059` 绿灯。

## 冻结上游规格（Vitest，25 份 `.spec.ts`）

- 主规格：`packages/core/agent-loop/tests/loop.spec.ts`（blob `8fe1bf1c35a44320ef12ee7a5fc85aa36dd56362`）
- 附加规格（24 份）：`agent-initiator`, `agent`, `cancel`, `config-session-id`, `contract-regressions`, `coverage-edges`, `input-lifecycle`, `interception`, `model`, `properties`, `request-error`, `request-freeze`, `request-reconstruction`, `resource-lifecycle`, `resume`, `scope-lifecycle`, `serial-listener-review`, `settings`, `shutdown-drain`, `system-prompt-admission`, `tool-calls`, `tool-executors`, `tool-order`, `tool-updates`
- 说明：`resume.spec.ts` 含 1 项上游 `it.skipIf(process.platform === 'win32')`（在 Windows 跳过，以 `vitest-report.json` 实际统计精确固定 `expected_vitest_count` / `expected_vitest_pending` / `expected_vitest_total_count`）。
- 明确超出范围：`packages/core/agent-loop/tests/request-cache.e2e.ts`（需要实时 DeepSeek API Key 的在线缓存 e2e 测试）。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 060 --repo D:/github/deepseek-harness` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 060 --repo D:/github/deepseek-harness` 通过（精确固定 `expected_vitest_count` / `pending` / `total`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_060_agent_loop_index.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. 跨期回归（`059`, `058`, `056`, `054`, `053`, `052`, `049`, `048`, `043`, `027`, `test_dsh_059_agent_loop_core.py`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用 `vendor/cosmokit/src/misc.at` 精确 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `index.at` 仅再导出上游 `index.ts` 列出的公共符号（`DEFAULT_MAX_PARALLEL_TOOL_CALLS`, `CONFIGURED_AGENT_IDENTITIES_KEY`, `LauncherAgentIdentity`, `ConfiguredAgentIdentities`, `Config`, `AgentLoop` 及对应纯 Auto 辅助函数/构造器），不导出 `agent.at`、`inbox.at`、`runtime_context.at`、`assistant_stream.at`。
- `PLAN_SPECS["060"].ts_typeprobe_exact_optional = False`：与 `PLAN_SPECS["046"]`–`["059"]` 一致。
- `PLAN_SPECS["060"].auto_rt_budget = 33_554_432`：7 套完整 7 服务运行时线性消耗约 18–19M WU（略超默认 `16,777,216`），仅对 `060` 显式传入 `A2X_RT_BUDGET` 并记入收据。

## 最终验证证据（`ed1e965`）

- `check-source 060`：PASS（`commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=4`, `scc_deferred_sources=[]`）。
- `compare 060`：PASS（`vitest=479/480`, `failed=0`, `pending=1`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `auto_rt_budget=33554432`, `bin_sha256=ab3429b8f9c8c7ef`）。
- `tests/test_dsh_060_agent_loop_index.py`：3/3 OK（基线 `2983256`，合入后 `main` 全量复验覆盖 `ed1e965`）。
- 跨期回归：`059`（3/3 OK）、`011`（4/4 OK）、`058`/`056`/`054`/`053`/`052`/`049`/`048`/`043`/`027` 全部 PASS。
- 独立复审：R1（`e3e44c73-5aac-4f63-9077-0817248e2214`）`FAIL`（2 blocking，已于 `ed1e965` 修复）→ R2（`a844e20a-a51a-44b4-9dea-7666edd10657`）`PASS`（`blocking_findings: 0`, `non_blocking_findings: 3`）。
