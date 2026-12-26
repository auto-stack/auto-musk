# PLAN-137 · `@deepseek-ai/dsh-agent-preset` 声明式预设行类插件（**1/1 完整包**，闭合 `packages/preset/` **3/3**）

- **状态**：已完成并归档（2026-12-27）
- **基线提交**：`e6848bf`（`main`）
- **实施提交**：`3abb12e`（`plan-137-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `030`, `103`

## 目标

移植 `@deepseek-ai/dsh-agent-preset` 全部 1 个源码文件（`src/index.ts`），闭合 `AgentPreset` 插件类（`static inject = ['agentPresets']`、`static [EntryGroup.key] = true`、`static Config` schema 及异步生成器 `[Service.init]()` 向 `ctx.agentPresets.register(config)` 注册并 yield 释放函数）。完成后 **`packages/preset/` 达成 3/3 闭合**（`agent-preset-registry`、`persona`、`agent-preset`）。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/preset/agent-preset/pac.at`
   - `packages/preset/agent-preset/src/index.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/preset/agent-preset/src/index.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."137"]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["137"]`（`expected_vitest_count=13`, `pending=1`, `total=14`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-agent-preset{,-types}.ts`
   - `packages/preset/agent-preset/tests/dsh_agent_preset.spec.at`
   - `tests/test_dsh_137_agent_preset.py`（含 5 项语义变异）

## 验收结果

- `check-source 137`：PASS（`manifests=397 vendor=9 symbols=2`）
- `compare 137`：PASS（`vitest=13/13 pending=1 total=14 auto_cases=4 traces=8 bin_sha256=69f079274160bd24`）
- `tests.test_dsh_137_agent_preset`：`Ran 4 tests in 528.572s OK`（5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 2`
