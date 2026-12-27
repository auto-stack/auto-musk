# PLAN-147 交付报告 · `@deepseek-ai/dsh-spill-local` 本地文件系统溢出后端（**3/3 完整包，闭合 `packages/spill/` 3/3**）

- **交付日期**：2026-12-27
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-147-dev` @ `87351c2`（变基前 `cb4f5cd` → 变基后 `87351c2`）+ `a0459a6`（复审阻塞修复）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[147-dsh-spill-local.md](../reviews/147-dsh-spill-local.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/store.ts` | `ba518cf035f817ff13df6f9e57de7738f5213f77` | `src/store.at` |
| `src/cleanup.ts` | `cbe9fbe307f801382ba3a6422b37f40809df01be` | `src/cleanup.at` |
| `src/index.ts` | `feb9f32fb30c37aecd3f405acac78767c79f273a` | `src/index.at` |

> 至此 **`packages/spill/` 3/3 全部闭合**（`PLAN-093` `dsh-spill`、`PLAN-146` `dsh-spill-policy`、`PLAN-147` `dsh-spill-local`）。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验（`a0459a6`） | `python -B tools/dsh/verify.py check-source 147` | PASS（`manifests=397 vendor=9 symbols=10`） |
| 双端轨迹与 Vitest（`a0459a6`） | `python -B tools/dsh/verify.py compare 147` | PASS（`vitest=39/39 auto_cases=5 traces=10 bin_sha256=a97077337ac1c75e`，`win32` 排除 3 条非管理员 `symlinkSync` `EPERM` 测试，总计 42） |
| 全量单测与 5 项变异（`87351c2`） | `python -B -m unittest tests.test_dsh_147_spill_local -v` | `Ran 4 tests in 1376.133s OK`（`max_workers=1`，5/5 变异以 `"TS vs Auto divergence"` 击杀） |

## 执行期间修复

1. `src/store.at`：移除注释中禁用词字面量；`>>` 移位改整数除法并用 `% 16`；owned `Str` push 补 `.move`；`List<Str>.pop()` 改重建截断循环；`JsVal.of_f64` 改 `JsVal.of_float`；移除 `save_text_file` 不可达 `while attempts < 8` 循环；反转 `sl_vfs_realpath` symlink 判断使循环正常 fallthrough。
2. `src/cleanup.at`：`cl_has_protected_ancestors` 中 `if parent == child { return true }` 改为 `break`，确保尾部 `return true` 可达；epoch ms 改 `f64`。
3. `src/index.at`：`schemastery` `.step()`/`.min()` 改用 `JsVal.of_int(...)`；`ctx.effect` 改为由 `effect_init` 返回 `dispose_cleanup` disposer；复审修复 `a0459a6` 改用 `js_spill_store_proto()` 并调用 `ctx.provide("spillStore", inst)`。
4. `tools/dsh/verify.py`：新增 `win32` 平台 3 条 `symlinkSync` 测试排除与期望计数 `39/42`（`pending=3`），变基后完整保留 `PLAN-146` 与 `PLAN-147`。
5. `packages/spill/spill-local/tests/dsh_spill_local.spec.at`：`case_5` 改为经 `ctx.get("spillStore")` 取得实例，验证服务注册生效。
