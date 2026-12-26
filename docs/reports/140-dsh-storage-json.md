# PLAN-140 交付报告 · `@deepseek-ai/dsh-storage-json`（**5/5 完整包**，`packages/storage/` **3/4**）

- **交付日期**：2026-12-27
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-140-dev` @ `905ceaf`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[140-dsh-storage-json.md](../reviews/140-dsh-storage-json.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 5`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/index.ts` | `634c143a0d6e81240067d932137456d18116b629` | `src/index.at` |
| `src/atomic.ts` | `9ef8bc41c162ced5c3e3c8be76b95b9ef369452a` | `src/atomic.at` |
| `src/format.ts` | `0f31c4cfb445f55f164bfb6a290af87b63d8385f` | `src/format.at` |
| `src/single-unit.ts` | `b30fa7f33ab84dc4552849a1daf5ffb7680f5ab2` | `src/single_unit.at` |
| `src/per-record-unit.ts` | `3284f64aba88dd845312ab844037488a6cf97f86` | `src/per_record_unit.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 140` | PASS（`manifests=397 vendor=9 symbols=13`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 140` | PASS（`vitest=58/58 auto_cases=4 traces=8 bin_sha256=dd176eb1a9683814`） |
| 完整单测 + 变异击杀 | `python -B -m unittest -v tests/test_dsh_140_storage_json.py` | `Ran 4 tests in 580.166s OK`（5/5 变异击杀） |

## 执行期间修复

1. Auto 保留字 `to`：将 `src/atomic.at:249` 与 `src/per_record_unit.at:223,242` 的参数/局部变量 `to` 重命名为 `to_path`。
2. `src/index.at`：移除与 `pub use` 重复的 3 条私有 `use`（`vfs_mkdir`、`open_single_unit`、`open_per_record_unit`）。
3. `take_thrown_val(m)` 签名适配：将 `format.at`、`per_record_unit.at`、`single_unit.at` 与 `dsh_storage_json.spec.at` 全部 4 处无参调用改为 `try { ... } catch m { ... take_thrown_val(m) }`，并补齐 spec 可空守卫。
4. `Str` 比较与切片适配：在 `per_record_unit.at` 将字符区间比较改为码点判断；在 `atomic.at` 与 `per_record_unit.at` 为 `.slice(...)` 补齐 `.to(Str)`；将不存在的 `Str.find(...)` 替换为 `str_contains`。
5. `tools/dsh/verify.py`：上游 `describe.each` 展开后 Vitest 实际为 `58/58`，同步更新 `PLAN_SPECS["140"]`。
