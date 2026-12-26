# PLAN-132 交付报告 · `@deepseek-ai/dsh-host-directory-picker`（**2/2 完整包**）

- **交付日期**：2026-12-26
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-132-dev` @ `1b8d204`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[132-dsh-host-directory-picker.md](../reviews/132-dsh-host-directory-picker.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 4`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/types.ts` | `db1dda57db1669e5899713123bba56c97911ffab` | `src/types.at` |
| `src/index.ts` | `f4eb0674a2d1e2dec93f35855ef4650f49974b25` | `src/index.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 132` | PASS（`manifests=397 vendor=9 symbols=3`） |
| 单测（`test_01`/`02`） | `python -B -m unittest -v tests/test_dsh_132_host_directory_picker.py` | PASS（首轮 `test_01`/`02` 全绿） |
| 变异击杀 + 对比（`test_03`/`04`） | `python -B -m unittest -v ...test_03_mutations_killed ...test_04_compare_passes` | `Ran 2 tests in 571.710s OK`（5/5 `"TS vs Auto divergence"`, `vitest=2/2`, `auto_cases=4`, `traces=8`） |

## 执行期间修复

1. `src/index.at` 与 `tests/dsh_host_directory_picker.spec.at`：新增 `construct_directory_picker_with_proto(ctx_js, proto)` 使子类实例携带子类自身原型与 `constructor`。
2. `tests/dsh_host_directory_picker.spec.at`：`case_2` 补齐 `s1`/`s2` 可空保护（对齐 TS `s?.capability().kind ?? null`），使 `wrong_service_name` 变异干净触发 `"TS vs Auto divergence"`。
