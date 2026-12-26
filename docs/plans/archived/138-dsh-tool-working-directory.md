# PLAN-138 · `@deepseek-ai/dsh-tool-working-directory` 会话工作目录读写工具插件（**1/1 完整包**）

- **状态**：已完成并归档（2026-12-27）
- **基线提交**：`afde161`（`main`）
- **实施提交**：`4241002`（`plan-138-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `058`, `069`

## 目标

移植 `@deepseek-ai/dsh-tool-working-directory` 全部 1 个源码文件（`src/index.ts`），闭合 `working_directory` 工具定义（`cd` 可选参数、输出 Schema 与 `render`、`exec.agent === undefined` 抛出 `ToolContextUnavailableError`、`args.cd === ""` 抛出 `ToolArgsError`、省略 `cd` 调 `workingDirectory.ensure` 否则调 `workingDirectory.set`）。上游无 `tests/*.spec.ts`，遵循 `PLAN-095` 双端探针与变异套件先例验证。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/session/tool-working-directory/pac.at`
   - `packages/session/tool-working-directory/src/index.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/session/tool-working-directory/src/index.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."138"]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["138"]`（`upstream_spec_rel=""`, `expected_vitest_count=0`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-tool-working-directory{,-types}.ts`
   - `packages/session/tool-working-directory/tests/dsh_tool_working_directory.spec.at`
   - `tests/test_dsh_138_tool_working_directory.py`（含 5 项语义变异）

## 验收结果

- `check-source 138`：PASS（`manifests=397 vendor=9 symbols=3`）
- `compare 138`：PASS（`vitest=skip(probe) auto_cases=4 traces=8 bin_sha256=fc30c8fc227fa114`）
- `tests.test_dsh_138_tool_working_directory`：`Ran 4 tests in 975.907s OK`（5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 2`
