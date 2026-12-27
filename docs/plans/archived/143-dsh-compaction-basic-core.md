# PLAN-143 · `@deepseek-ai/dsh-compaction-basic` 核心模块（第 1/2 片，**3/5**）

- **状态**：已完成并归档（2026-12-27）
- **基线提交**：`a83d3d7`（`main`）
- **实施提交**：`c1b64b1`（`plan-143-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `036`, `048`, `056`

## 目标

移植 `@deepseek-ai/dsh-compaction-basic` 的 3 个核心源码文件（`src/types.ts`、`src/config.ts`、`src/summarizer.ts`），其余 2 个文件（`src/region.ts`、`src/index.ts`）显式记录于 `scc_deferred_sources` 留待 `PLAN-144` 收口并闭合 `packages/compaction/` **5/5**。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/compaction/compaction-basic/pac.at`
   - `packages/compaction/compaction-basic/src/{types,config,summarizer}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/compaction/compaction-basic/src/{types,config,summarizer}.toml`（含诚实 `[gaps]`：`region.ts`/`index.ts` 推迟至 `PLAN-144`）
   - `upstream/dsh.lock`：`[leaves."143"]` + 2 条 `[[leaves."143".scc_peer_sources]]`，`scc_deferred_sources = ["packages/compaction/compaction-basic/src/region.ts", "packages/compaction/compaction-basic/src/index.ts"]`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["143"]`（`expected_vitest_count=122`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-compaction-basic-core{,-types}.ts`
   - `packages/compaction/compaction-basic/tests/dsh_compaction_basic_core.spec.at`（使用真实 `BlockAssembler` 与 `v.is_frozen()`）
   - `tests/test_dsh_143_compaction_basic_core.py`（含 5 项语义变异）

## 验收结果

- `check-source 143`：PASS（`manifests=397 vendor=9 symbols=7`）
- `compare 143`：PASS（`vitest=122/122 auto_cases=4 traces=8 bin_sha256=2be1f18ca4da3507`）
- `tests.test_dsh_143_compaction_basic_core`：`Ran 4 tests in 911.093s OK`（5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 3`
