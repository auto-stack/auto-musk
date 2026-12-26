# PLAN-137 交付报告 · `@deepseek-ai/dsh-agent-preset`（**1/1 完整包**，闭合 `packages/preset/` **3/3**）

- **交付日期**：2026-12-27
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-137-dev` @ `3abb12e`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[137-dsh-agent-preset.md](../reviews/137-dsh-agent-preset.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 2`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/index.ts` | `2e718fa4543e6fe6e0c562044bf20e372000b071` | `src/index.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 137` | PASS（`manifests=397 vendor=9 symbols=2`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 137` | PASS（`vitest=13/13 pending=1 total=14 auto_cases=4 traces=8 bin_sha256=69f079274160bd24`） |
| 完整单测 + 变异击杀 | `python -B -m unittest -v tests/test_dsh_137_agent_preset.py` | `Ran 4 tests in 528.572s OK`（5/5 变异击杀） |

## 执行期间修复

1. `upstream/dsh.lock`：`expected_type_imports` 补齐重复的第二条 `@deepseek-ai/dsh-agent-preset-registry`。
2. `dsh_agent_preset.spec.at` `case_2`：对 `reg_list.arr_get(0).id` 增加 `!is_nullable` 保护，使 `wrong_register_cfg` 变异干净输出 `registered_id: ""` 并触发 `"TS vs Auto divergence"`。
