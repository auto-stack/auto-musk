# PLAN-135 · `@deepseek-ai/dsh-deliverable-file-references` 文件引用与交付提示插件（**1/1 完整包**，`packages/deliverables/` 2/3）

- **状态**：已完成并归档（2026-12-26）
- **基线提交**：`5423faa`（`main`）
- **实施提交**：`b3c6151`（`plan-135-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `049`

## 目标

移植 `@deepseek-ai/dsh-deliverable-file-references` 全部 1 个源码文件（`src/index.ts`），闭合 `deliverable-file-references` 插件元数据、`inject` 声明及 `ui:deliverable-file-references` 系统提示段落注册（含 `DELIVERABLE_FILE_REFERENCES` 顺序键 `9000` 及逐字精确的 `FILE_REFERENCE_PROMPT`，保留 U+2013 `–`）。完成后 `packages/deliverables/` 达成 **2/3**（剩余 `workspace-changes`）。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/deliverables/deliverable-file-references/pac.at`
   - `packages/deliverables/deliverable-file-references/src/index.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/deliverables/deliverable-file-references/src/index.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."135"]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["135"]`（`expected_vitest_count=1`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-deliverable-file-references{,-types}.ts`
   - `packages/deliverables/deliverable-file-references/tests/dsh_deliverable_file_references.spec.at`
   - `tests/test_dsh_135_deliverable_file_references.py`（含 5 项语义变异，含 `corrupted_en_dash`）

## 验收结果

- `check-source 135`：PASS（`manifests=397 vendor=9 symbols=3`）
- `tests.test_dsh_135_deliverable_file_references`：`Ran 4 tests in 706.550s OK`（`vitest=1/1` 含 4 份快照校验、`auto_cases=4`、`traces=8`、5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 1`
