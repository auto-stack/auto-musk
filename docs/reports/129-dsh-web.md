# PLAN-129 交付报告 · `@deepseek-ai/dsh-web`（**2/2 完整包**）

- **交付日期**：2026-12-26
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-129-dev` @ `b6a10b2` → `01c1ab2`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[129-dsh-web.md](../reviews/129-dsh-web.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/types.ts` | `4fa405e0c71301ff494189983c13e0be7e04ed26` | `src/types.at` |
| `src/index.ts` | `2a645bb344cb0b154eadf769915d7bb7c77e1bc1` | `src/index.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验（`01c1ab2`） | `python -B tools/dsh/verify.py check-source 129` | PASS（`manifests=397 vendor=9 symbols=3`） |
| 双端轨迹与 Vitest（`01c1ab2`） | `python -B tools/dsh/verify.py compare 129` | PASS（`vitest=45/45 auto_cases=4 traces=8 bin_sha256=ae7a1a04f278bbd8`） |
| 完整单测 + 变异击杀（`b6a10b2`） | `python -B -m unittest -v tests/test_dsh_129_web.py` | `Ran 4 tests in 1435.194s OK`（5/5 变异击杀） |

## 执行期间修复

1. `src/index.at`：`WebCb { st: ... }` 字段名修正；`arr_set_len(0)` 替换为 `arr_splice_remove_one(idx)`；复审 R1 发现 `bind_typert_remote` 返回值未赋值，于 `01c1ab2` 通过 `proxy_set` 写入 `self_obj.typertRemote` 并在双端 `case_4` 校验 `{ serviceKey, namespace, frozen }`。
2. `tests/dsh_web.spec.at`：`Context.create()` → `Context.new()`；`logger.set_str("warn", ...)` 改为 `proxy_set` 穿透 `PROXY_TRACEABLE`；`err_is_error` 使用 `is_web_error(err)`。
3. `tools/dsh/verify.py`：`PLAN_SPECS["129"].expected_vitest_count` 修正为 `45`（上游 `it.each` 展开后实测 `45/45`）。
