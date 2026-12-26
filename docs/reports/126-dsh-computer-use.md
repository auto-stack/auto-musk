# PLAN-126 交付报告 · `@deepseek-ai/dsh-computer-use`（**2/2 完整包**）

- **交付日期**：2026-12-26
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-126-dev` @ `70c66a0`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[126-dsh-computer-use.md](../reviews/126-dsh-computer-use.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/brand.ts` | `fb2895cc72a23d566cb0f08519d05b7eb49cc142` | `src/brand.at` |
| `src/index.ts` | `139acff4473255a1b4d7132f670f997554e2cad1` | `src/index.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 126` | PASS（`manifests=397 vendor=9 symbols=2`） |
| 完整单测 + 变异 + 双端对比 | `python -B -m unittest -v tests/test_dsh_126_computer_use.py` | `Ran 4 tests in 1500.880s OK`（5/5 变异击杀） |

## 执行期间修复

1. `src/index.at`：`register` 改用调用方 `this_arg.ctx`（回退 `st.ctx`），使子插件卸载时自动释放注册槽位。
2. `src/index.at` 与 `index.toml`：采用 Option B（零改动 `vendor/cordis`），通过 `define_data_descriptor` 在实例镜像 `providerName` 并在 `[gaps]` 诚实记录。
3. 双端探针与变异测试：`case_3`/`case_4` 包装 `errMsg` 捕获拒绝冲突，变异 #5 替换为 `register_ignores_caller_ctx`。
