# PLAN-060 交付报告 · `@deepseek-ai/dsh-agent-loop` 驱动循环 `ReactLoopAgent`、`AgentLoop` 服务与入口桶（第 2/2 片）

- **状态**：已通过独立复审 R2（`VERDICT: PASS`，`blocking_findings: 0`，R1 发现的 2 项阻塞问题已在 `ed1e965` 修复）
- **包闭合**：`@deepseek-ai/dsh-agent-loop` **`6/6`** 源文件闭合（`scc_deferred_sources = []`），跨 `PLAN-059` + `PLAN-060` 合计 Vitest **`507/508`** 通过（`0` 失败，`1` 项 Windows `it.skipIf(process.platform === 'win32')` 跳过）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **分支 / 提交**：`plan-060-dev`（基线 `2983256` + 修复 `ed1e965`，基于 `main` @ `b6b3b3a`）
- **关联文档**：[归档计划](../plans/archived/060-dsh-agent-loop-index.md) · [独立复审](../reviews/060-dsh-agent-loop-index.md) · [agent 映射](../../upstream/maps/packages/core/agent-loop/src/agent.toml) · [index 映射](../../upstream/maps/packages/core/agent-loop/src/index.toml)

## 交付清单

- `packages/core/agent-loop/pac.at`（新增 `schemastery`, `dsh_brand`, `dsh_timeout`, `util_crypto`, `dsh_scope`, `dsh_session_persistence`, `dsh_system_prompt`, `dsh_tools`）。
- `packages/core/agent-loop/src/{agent,index}.at`（纯 Auto，0 CRLF，闭合 `6/6` 源文件，`scc_deferred_sources = []`）。
- `packages/core/agent-loop/tests/agent_loop_index.spec.at`、`tools/dsh/probes/agent-loop-index{,-types}.ts`、`upstream/dsh.lock` `[leaves."060"]`、`upstream/maps/packages/core/agent-loop/src/{agent,index}.toml`、`tools/dsh/verify.py`（新增可选 `PlanSpec.auto_rt_budget`，仅 `PLAN_SPECS["060"] = 33_554_432`；补齐 `PLAN_SPECS["059"].auto_pac_deps` 的 `dsh_session_persistence`；固定 `479/1/480`）、`tests/test_dsh_060_agent_loop_index.py`。

## 验证结果（worktree `ed1e965` / `2983256`）

| 检查项 | 结果 | 关键证据 |
|---|---|---|
| `check-source 060`（R2 `ed1e965`） | PASS | `commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=4`, `scc_deferred_sources=[]` |
| `compare 060`（R2 `ed1e965`） | PASS | `vitest=479/480`（`passed=479, failed=0, pending=1`）, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `auto_rt_budget=33554432`, `bin_sha256=ab3429b8f9c8c7ef`, `ts_resolved_imports` 覆盖全部 `6/6` 源文件 |
| `tests/test_dsh_060_agent_loop_index.py`（基线 `2983256`） | PASS | `test_01`（修正 `neg2` 后 `73.497s` OK）、`test_02` OK、`test_03` OK（2 负控 + 4 语义变异全杀） |
| `tests/test_dsh_059_agent_loop_core.py`（基线 `2983256`） | PASS | `Ran 3 tests in 1481.505s — OK`（含完整 `compare 059`） |
| `tests/test_dsh_011_verify_contract.py`（基线 `2983256`） | PASS | `Ran 4 tests in 172.081s — OK` |
| `compare 058`（跨期回归，基线 `2983256`） | PASS | `vitest=208/208`, `auto_cases=4`, `traces=8`, `bin_sha256=f45356662cffa7b1` |
| `compare 056`（跨期回归，基线 `2983256`） | PASS | `vitest=28/28`, `auto_cases=4`, `traces=8`, `bin_sha256=355ee5c5b3fd3f20` |
| `compare 054`（跨期回归，基线 `2983256`） | PASS | `vitest=18/18`, `auto_cases=4`, `traces=8`, `bin_sha256=9320e5eeae2ab4b5` |
| `compare 053`（跨期回归，基线 `2983256`） | PASS | `vitest=81/81`, `auto_cases=4`, `traces=8`, `bin_sha256=77db95c25bc70ce4` |
| `compare 052`（跨期回归，基线 `2983256`） | PASS | `vitest=475/475`, `auto_cases=4`, `traces=8`, `bin_sha256=af4b7dca83a8c50f` |
| `compare 049`（跨期回归，基线 `2983256`） | PASS | `vitest=87/87`, `auto_cases=4`, `traces=8`, `bin_sha256=fe88024029e478ac` |
| `compare 048`（跨期回归，基线 `2983256`） | PASS | `vitest=139/139`, `auto_cases=4`, `traces=8`, `bin_sha256=9f0499abf72e6d18` |
| `compare 043`（跨期回归，基线 `2983256`） | PASS | `vitest=60/60`, `auto_cases=4`, `traces=8`, `bin_sha256=8d6db3577749b5b6` |
| `compare 027`（跨期回归，基线 `2983256`） | PASS | `vitest=skip(probe)`, `auto_cases=4`, `traces=8`, `bin_sha256=89c824791f11c6d6` |
| 纯净度 / LF / `wt-guard.ps1` | PASS | 0 `.rs`、0 `use.rs`、0 `extern "C"`、128 条跨包 `use` 全走 `<pkg>.index.*`、全部 `JsCallable` 2 字段、精确 `TAG_*` 常量、0 CRLF、`wt-guard: clean` |

## 说明

- `auto_rt_budget=33_554_432`：因 `agent_loop_index.spec.at` 独立运行 7 套完整 7 服务 Cordis/DSH 运行时（线性消耗 ~18–19M WU，略超默认 `16,777,216` WU 预算），经 `PlanSpec.auto_rt_budget` 严格仅在 `PLAN-060` 显式传入 `A2X_RT_BUDGET=33554432` 并记入收据，其余所有计划保持默认预算不变。
- `packages/core/agent-loop/tests/request-cache.e2e.ts` 为需真实 DeepSeek API Key 的在线缓存 e2e 测试，按计划明确排除。
