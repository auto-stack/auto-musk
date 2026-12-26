# PLAN-141 · `@deepseek-ai/dsh-tool-skill` 技能加载工具与会话目录插件（**1/1 完整包**）

- **状态**：已完成并归档（2026-12-27）
- **基线提交**：`84fcb1e`（`main`）
- **实施提交**：`a536043`（`plan-141-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `048`, `052`, `056`, `058`, `069`, `081`

## 目标

移植 `@deepseek-ai/dsh-tool-skill` 全部源码（`src/index.ts`），提供面向模型的 `skill` 加载工具、用户显式 `/<name>` 手势注入监听与可见性匹配的持久 `skill-catalog` 会话目录监听，并在纯 Auto 中内联 FIPS 180-4 SHA-256 摘要（避免引入 `attachment-local`/`sharp` 依赖）。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/skill/tool-skill/pac.at`
   - `packages/skill/tool-skill/src/index.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/skill/tool-skill/src/index.toml`（含诚实 `[gaps]` 声明：`inject_array`、`config_schema`、`inline_sha256`）
   - `upstream/dsh.lock`：`[leaves."141"]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["141"]`（`expected_vitest_count=34`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-tool-skill{,-types}.ts`（驱动真实 Cordis `ctx.waterfall`）
   - `packages/skill/tool-skill/tests/dsh_tool_skill.spec.at`
   - `tests/test_dsh_141_tool_skill.py`（含 5 项语义变异）

## 验收结果

- `check-source 141`：PASS（`manifests=397 vendor=9 symbols=4`）
- `compare 141`：PASS（`vitest=34/34 auto_cases=4 traces=8 bin_sha256=c137021c5e5da3ed`）
- `test_01`/`test_02`/`test_04`（task-39781）：PASS；`test_03_mutations_killed`（task-39789）：`Ran 1 test in 488.113s OK`（5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 3`
