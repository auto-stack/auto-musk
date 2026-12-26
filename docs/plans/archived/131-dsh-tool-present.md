# PLAN-131 · `@deepseek-ai/dsh-tool-present` 显式工作区文件交付声明工具（**2/2 完整包**）

- **状态**：已完成并归档（2026-12-26）
- **基线提交**：`6d338f8`（`main`）
- **实施提交**：`246053a`（`plan-131-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `048`, `052`, `056`, `058`, `066`, `069`

## 目标

移植 `@deepseek-ai/dsh-tool-present` 全部 2 个源码文件（`src/types.ts`、`src/index.ts`），闭合 `present` 作用域交付声明工具（配置校验、常规文件/符号链接双重校验、中止门控及成功 `tools/result` 后提交 `deliverables/presented` 会话事件）。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/deliverables/tool-present/pac.at`
   - `packages/deliverables/tool-present/src/{types,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/deliverables/tool-present/src/{types,index}.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."131"]` + `[[leaves."131".scc_peer_sources]]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["131"]`（`present.spec.ts`，跳过无测试的 `built-errors.e2e.ts`；Win32 排除 2 条非特权 `symlink()` `EPERM` 用例，`expected_vitest_count=8`, `pending=2`, `total=10`，`expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-tool-present{,-types}.ts`
   - `packages/deliverables/tool-present/tests/dsh_tool_present.spec.at`
   - `tests/test_dsh_131_tool_present.py`（含 5 项语义变异）

## 验收结果

- `check-source 131`：PASS（`manifests=397 vendor=9 symbols=5`）
- `compare 131`：PASS（`vitest=8/8` on Win32 / `pending=2` / `total=10`, `auto_cases=4 traces=8 bin_sha256=cde8b69959fe4ae8`）
- `tests.test_dsh_131_tool_present`：`test_01`/`test_02`/`test_04` PASS + `test_03_mutations_killed`（更新 `stat_missing_skipped` → `stat_missing_wrong_code` 后 `Ran 1 test in 841.639s OK`，5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 3`
