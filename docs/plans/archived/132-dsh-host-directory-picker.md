# PLAN-132 · `@deepseek-ai/dsh-host-directory-picker` 目录选择器能力接缝（**2/2 完整包**）

- **状态**：已完成并归档（2026-12-26）
- **基线提交**：`8c4326f`（`main`）
- **实施提交**：`1b8d204`（`plan-132-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`

## 目标

移植 `@deepseek-ai/dsh-host-directory-picker` 全部 2 个源码文件（`src/types.ts`、`src/index.ts`），闭合 `ctx.directoryPicker` 抽象目录选择接缝与 `DirectoryPickerError` 错误类型。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/host/directory-picker/pac.at`
   - `packages/host/directory-picker/src/{types,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/host/directory-picker/src/{types,index}.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."132"]` + `[[leaves."132".scc_peer_sources]]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["132"]`（`expected_vitest_count=2`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-host-directory-picker{,-types}.ts`
   - `packages/host/directory-picker/tests/dsh_host_directory_picker.spec.at`
   - `tests/test_dsh_132_host_directory_picker.py`（含 5 项语义变异）

## 验收结果

- `check-source 132`：PASS（`manifests=397 vendor=9 symbols=3`）
- `compare 132`：PASS（`vitest=2/2 auto_cases=4 traces=8 bin_sha256=83f9753e0bec4789`）
- `tests.test_dsh_132_host_directory_picker`：`test_01`/`test_02` PASS + `test_03_mutations_killed` & `test_04_compare_passes` (`Ran 2 tests in 571.710s OK`, 5/5 变异以 `"TS vs Auto divergence"` 击杀)
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 4`
