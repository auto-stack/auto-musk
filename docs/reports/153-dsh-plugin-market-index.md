# PLAN-153 交付报告 · `@deepseek-ai/dsh-plugin-market-index` 插件市场索引格式校验与安装参数（**2/2 完整包**）

- **交付日期**：2026-12-28
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-153-dev` @ `7607a8799de595e6402e6fc8e44ad3deb4965a14`（基线 `1c2da07`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[153-dsh-plugin-market-index.md](../reviews/153-dsh-plugin-market-index.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/types.ts` | `b25f5c704351f99af35de30f60653d79868ebecf` | `src/types.at` |
| `src/index.ts` | `ecfdfcc01005abc9b884d2b64f89f1828323ce60` | `src/index.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 153` | PASS（`manifests=397 vendor=9 symbols=15`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 153` | PASS（`vitest=18/18 auto_cases=3 traces=6 bin_sha256=f5c94b421e9a22c0`） |
| 全量单测与 5 项变异 | `python -B -m unittest tests.test_dsh_153_plugin_market_index -v` | `Ran 4 tests in 1473.455s OK`（`max_workers=1`，5/5 变异以 `"TS vs Auto divergence"` 击杀） |

## 执行期间修复

1. `upstream/dsh.lock`：将 `leaves."153"` `expected_type_imports` 对齐上游两条 `'./types.ts'`（`import type` + `export type *`）。
2. `packages/util/plugin-market-index/tests/dsh_plugin_market_index.spec.at`：将 `mk_git_doc` 提升为顶层函数，并将 `str_repeat` 改为倍增 O(n) 拼接避免 43 KB 构造超预算。
3. `packages/util/plugin-market-index/src/index.at`：`pm_string_at` 改用零分配 `pm_has_non_ws`，`pm_icon` 直接在 UTF-16 码元切片上校验 base64 与解码字节数，避免对 43 KB `data:` URL 调用 O(n²) `or_decode_utf8`。
