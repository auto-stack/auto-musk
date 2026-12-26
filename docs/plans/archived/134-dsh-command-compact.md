# PLAN-134 · `@deepseek-ai/dsh-command-compact` 手动 `/compact` 斜杠命令插件（**1/1 完整包**）

- **状态**：已完成并归档（2026-12-26）
- **基线提交**：`5709c36`（`main`）
- **实施提交**：`9da3667`（`plan-134-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `074`, `084`

## 目标

移植 `@deepseek-ai/dsh-command-compact` 全部 1 个源码文件（`src/index.ts`），闭合 `/compact` 斜杠命令注册、`commandId` 透传、参数裁剪、成功统计、错误映射与 `ManualCompactionError` 穿透以及 LIFO 卸载排空语义。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/compaction/command-compact/pac.at`
   - `packages/compaction/command-compact/src/index.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/compaction/command-compact/src/index.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."134"]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["134"]`（`expected_vitest_count=12`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-command-compact{,-types}.ts`
   - `packages/compaction/command-compact/tests/dsh_command_compact.spec.at`
   - `tests/test_dsh_134_command_compact.py`（含 5 项语义变异）

## 验收结果

- `check-source 134`：PASS（`manifests=397 vendor=9 symbols=3`）
- `compare 134`：PASS（`vitest=12/12 auto_cases=4 traces=8 bin_sha256=1a953de1aa010dc1`）
- `tests.test_dsh_134_command_compact`：`Ran 4 tests in 649.588s OK`（5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 5`
