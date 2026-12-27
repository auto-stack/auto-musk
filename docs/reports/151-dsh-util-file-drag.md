# PLAN-151 交付报告 · `@deepseek-ai/dsh-util-file-drag` 文件导出命名与拖拽契约（**1/1 完整包**）

- **交付日期**：2026-12-28
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-151-dev` @ `fb47942766976a69c37677bc1c3f044d209155a9`（基线 `3dbc8a0`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[151-dsh-util-file-drag.md](../reviews/151-dsh-util-file-drag.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 1`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/index.ts` | `02cc43cba86a4ded2f3b066c8c85177a953f7501` | `src/index.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 151` | PASS（`manifests=397 vendor=9 symbols=7`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 151` | PASS（`vitest=15/15 auto_cases=3 traces=6 bin_sha256=60e9b78c6671fe64`） |
| 全量单测与 5 项变异 | `python -B -m unittest tests.test_dsh_151_util_file_drag -v` | `Ran 4 tests in 1365.786s OK`（`max_workers=1`，5/5 变异以 `"TS vs Auto divergence"` 击杀） |

## 执行期间修复

1. `upstream/maps/packages/util/file-drag/src/index.toml`：补齐 `test_path`、`test_blob`、`status = "ported"`，并将 `resolveDragFileName` `kind` 规范为 `"fn"`。
2. `packages/util/file-drag/pac.at`：改用标准 `dep "..." { path: "..." }` 声明格式。
3. `packages/util/file-drag/tests/dsh_util_file_drag.spec.at`：将保留字参数 `ext` 重命名为 `out_ext`。
