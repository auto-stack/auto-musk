# PLAN-133 · `@deepseek-ai/dsh-workflow` 工作流能力接缝与事件隔离（**3/3 完整包**）

- **状态**：已完成并归档（2026-12-26）
- **基线提交**：`2aad1f7`（`main`）
- **实施提交**：`435f7a9`（`plan-133-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `034`, `048`, `052`, `056`

## 目标

移植 `@deepseek-ai/dsh-workflow` 全部 3 个源码文件（`src/types.ts`、`src/runtime-types.ts`、`src/index.ts`），闭合 `ctx.workflowEngine` 抽象服务接缝、`WorkflowRunId`、`WorkflowError`（含 `fatal` 语义）、`isFatalWorkflowError` 及 `workflow/*` 监听器全隔离派发。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/workflow/workflow/pac.at`
   - `packages/workflow/workflow/src/{types,runtime_types,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/workflow/workflow/src/{types,runtime-types,index}.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."133"]` + 2 条 `[[leaves."133".scc_peer_sources]]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["133"]`（`expected_vitest_count=9`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-workflow{,-types}.ts`
   - `packages/workflow/workflow/tests/dsh_workflow.spec.at`
   - `tests/test_dsh_133_workflow.py`（含 5 项语义变异）

## 验收结果

- `check-source 133`：PASS（`manifests=397 vendor=9 symbols=5`）
- `compare 133`：PASS（`vitest=9/9 auto_cases=4 traces=8 bin_sha256=0ffb7922a03a5cc2`）
- `tests.test_dsh_133_workflow`：`Ran 4 tests in 597.703s OK`（5/5 变异以 `"TS vs Auto divergence"` 击杀，零修复首轮通过）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 5`
