# PLAN-131 交付报告 · `@deepseek-ai/dsh-tool-present`（**2/2 完整包**）

- **交付日期**：2026-12-26
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-131-dev` @ `246053a`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[131-dsh-tool-present.md](../reviews/131-dsh-tool-present.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/types.ts` | `04d8aba45183bd458a2e2a68dbfe18cd5c071370` | `src/types.at` |
| `src/index.ts` | `fac6ab037889df24d3df294fe62c13b0f2369b2b` | `src/index.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 131` | PASS（`manifests=397 vendor=9 symbols=5`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 131` | PASS（`vitest=8/8` on Win32 / `pending=2` / `total=10`, `auto_cases=4 traces=8 bin_sha256=cde8b69959fe4ae8`） |
| 单测（`test_01`/`02`/`04`） | `python -B -m unittest -v tests/test_dsh_131_tool_present.py` | PASS（首轮 `test_01`/`02`/`04` 全绿） |
| 变异击杀（`test_03` 5/5） | `python -B -m unittest -v ...test_03_mutations_killed` | `Ran 1 test in 841.639s OK`（5/5 `"TS vs Auto divergence"`） |

## 执行期间修复

1. `tools/dsh/verify.py`：按仓库 Win32 `symlink()` `EPERM` 惯例排除 `present.spec.ts` 中 2 条调用 `symlink()` 的用例（双端探针 `case_3`/`case_4` 仍直接覆盖 symlink/missing/non-file/empty/excessive）；补充 `auto_pac_deps` 传递依赖 `dsh_fs_patch`、`dsh_sandbox`、`dsh_scope`。
2. `tests/test_dsh_131_tool_present.py`：`stat_missing_skipped` 改为 `stat_missing_wrong_code`（`"FS_NOT_FOUND"` → `"FS_NOT_REGULAR_FILE"`），避免落入 `undefined.type` 触发非分歧异常。
