# PLAN-144 · `@deepseek-ai/dsh-compaction-basic` 引擎与区域事务（第 2/2 片，**5/5 完成，闭合 `packages/compaction/` 5/5**）

- **状态**：已完成并归档（2026-12-27）
- **基线提交**：`5fad242`（`main`）
- **实施提交**：`a8bd683`（`plan-144-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `036`, `048`, `049`, `052`, `056`, `074`, `084`, `099`, `130`, `143`

## 目标

移植 `@deepseek-ai/dsh-compaction-basic` 剩余 2 个源码文件（`src/region.ts`、`src/index.ts`），闭合该包全部 5/5 文件，同时闭合 `packages/compaction/` 全部 5/5 包。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/compaction/compaction-basic/pac.at`：新增 `util_crypto`、`dsh_timeout`、`dsh_session`、`dsh_compaction` 依赖。
   - `packages/compaction/compaction-basic/src/region.at`（镜像 `src/region.ts`, blob `7b3d77d299881fa47b8dfdab7fae0a92cd7d462c`）
   - `packages/compaction/compaction-basic/src/index.at`（镜像 `src/index.ts`, blob `096fa72fe46a1a715a3a34a2a109b4dc379de42b`）
2. **来源映射与锁文件**：
   - `upstream/maps/packages/compaction/compaction-basic/src/{region,index}.toml`
   - `upstream/dsh.lock`：`[leaves."144"]`（`scc_deferred_sources = []`，记录主 `test`/`test_blob` `compaction-basic.spec.ts`）
3. **验证与变异测试**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["144"]`（覆盖全部 5 个上游 Vitest 文件，合计 `169` 例）
   - `tools/dsh/probes/dsh-compaction-basic{,-types}.ts`
   - `packages/compaction/compaction-basic/tests/dsh_compaction_basic.spec.at`
   - `tests/test_dsh_144_compaction_basic.py`（5 项语义变异）

## 验收结果

- `check-source 144`：PASS（`manifests=397 vendor=9 symbols=8`）
- `compare 144`：PASS（`vitest=169/169 auto_cases=5 traces=10 bin_sha256=1112c574724e22d3`）
- `tests.test_dsh_144_compaction_basic`：`Ran 4 tests in 1751.198s OK`（5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 5`
