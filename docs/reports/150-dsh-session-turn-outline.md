# PLAN-150 交付报告 · `@deepseek-ai/dsh-session-turn-outline` 会话回合大纲投影单元（**4/4 完整包**）

- **交付日期**：2026-12-27
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-150-dev` @ `e6ea69d66a38a268aa567d455b42122b3868b845`（基线 `26eddec`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[150-dsh-session-turn-outline.md](../reviews/150-dsh-session-turn-outline.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 4`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/types.ts` | `d7d50d3c3247c15831161eb1bfb484c0325e9be8` | `src/types.at` |
| `src/client.ts` | `9d15affea05aac9c38ee461ef131a89088acea33` | `src/client.at` |
| `src/projection.ts` | `bee33132658dbf16e5585de8ed2dcc8a98ffd322` | `src/projection.at` |
| `src/index.ts` | `a5dd6f2198e869d0052244f76d9aacaee079f6b8` | `src/index.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 150` | PASS（`manifests=397 vendor=9 symbols=6`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 150` | PASS（`vitest=16/16 auto_cases=5 traces=10 bin_sha256=23d9edff36ac7ce5`） |
| 全量单测与 5 项变异 | `python -B -m unittest tests.test_dsh_150_session_turn_outline -v` | `Ran 4 tests in 1937.283s OK`（`max_workers=1`，5/5 变异以 `"TS vs Auto divergence"` 击杀） |

## 执行期间修复

1. `upstream/dsh.lock`：补齐 `[leaves."150"]`；修正编辑时误截断的 `leaves."149"` `projection.ts` `source_blob` 回完整 40 位 `39b8916dd482025e80bdb3a72ca4b74b2a614eed`；移除 `leaves."150"` `projection.ts` `expected_type_imports` 中多余的 `@deepseek-ai/dsh-session`（属 runtime static import）。
2. `tools/dsh/verify.py`：更新 `PLAN_SPECS["150"]` 上游 Vitest 总数为 `16`。
3. `packages/session/session-turn-outline/src/projection.at`：将 3 处 `!to_gp(...).as_bool()`（第 308、448、460 行）提取为布尔局部变量，避免 Auto 一元 `!` 优先级绑定到 `.as_bool()` 之前导致编译报错。
4. 提交时剔除误暂存的 `tools/dsh/__pycache__/verify.cpython-314.pyc` 并 amend 为 `e6ea69d`。
