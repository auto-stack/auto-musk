# PLAN-130 · `@deepseek-ai/dsh-compaction-tool-result-pruner` 工具结果无模型头中尾剪枝（**3/3 完整包**）

- **状态**：已完成并归档（2026-12-26）
- **基线提交**：`873651c`（`main`）
- **实施提交**：`1c9674e`（`plan-130-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `036`, `048`, `052`, `084`, `099`

## 目标

移植 `@deepseek-ai/dsh-compaction-tool-result-pruner` 全部 3 个源码文件（`src/types.ts`、`src/config.ts`、`src/index.ts`），闭合可重放、无模型的 Unicode 码点级 `tool/result` 头/中/尾剪枝与 `compaction/prune` 影子计价协议，解锁 `dsh-compaction-basic`。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/compaction/compaction-tool-result-pruner/pac.at`
   - `packages/compaction/compaction-tool-result-pruner/src/{types,config,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/compaction/compaction-tool-result-pruner/src/{types,config,index}.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."130"]` + 2 条 `[[leaves."130".scc_peer_sources]]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["130"]`（含 `loader-composition.spec.ts`，`expected_vitest_count=12`, `expected_auto_cases=4`）
   - `tools/dsh/probes/compaction-tool-result-pruner{,-types}.ts`
   - `packages/compaction/compaction-tool-result-pruner/tests/dsh_compaction_tool_result_pruner.spec.at`
   - `tests/test_dsh_130_compaction_tool_result_pruner.py`（含 5 项语义变异）

## 验收结果

- `check-source 130`：PASS（`manifests=397 vendor=9 symbols=6`）
- `compare 130`：PASS（`vitest=12/12 auto_cases=4 traces=8 bin_sha256=e66e446a8b0686ae`）
- `tests.test_dsh_130_compaction_tool_result_pruner`：`test_01`/`test_02`/`test_04` PASS + `test_03_mutations_killed`（更新 `marker_omitted_on_prune` 锚点后 `Ran 1 test in 882.464s OK`，5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 4`
