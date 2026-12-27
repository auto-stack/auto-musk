# PLAN-152 交付报告 · `@deepseek-ai/dsh-util-ripgrep` 打包 ripgrep 解析与流式行读取（**1/1 完整包**）

- **交付日期**：2026-12-28
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-152-dev` @ `3e0d0df16134cfd6d95d3f21ed5e4460635081fa`（基线 `0e14e0c`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[152-dsh-util-ripgrep.md](../reviews/152-dsh-util-ripgrep.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 2`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/index.ts` | `e9ca71e63618acc75b8cd3308d38c42e423354f8` | `src/index.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 152` | PASS（`manifests=397 vendor=9 symbols=4`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 152` | PASS（`vitest=14/14 auto_cases=3 traces=6 bin_sha256=c70d2ecd6d851d22`） |
| 全量单测与 5 项变异 | `python -B -m unittest tests.test_dsh_152_util_ripgrep -v` | `Ran 4 tests in 1063.745s OK`（`max_workers=1`，5/5 变异以 `"TS vs Auto divergence"` 击杀） |

## 执行期间修复

1. `tools/dsh/verify.py`：`PLAN_SPECS["152"].auto_pac_deps` 补齐 `dsh_subprocess` 传递依赖 `dsh_http_proxy`。
2. `packages/util/ripgrep/src/index.at` & `dsh_util_ripgrep.spec.at`：规避 Auto 保留字 `spec`（改 `spawn_spec`）；`promise_all` 实参改用 `JsVal.of_array()`；`rg_gp_sym` 参数类型由 `int` 修正为 `JsSymbol`；测试用 `proxy_set(..., JsKey.sym(sym_async_iterator()), ...)` 并守卫 `count_true` 中可选 `"n"`。
3. `tests/test_dsh_152_util_ripgrep.py`：隔离根目录仅复制 `ISO_ROOT_DIRS = ("upstream", "vendor", "packages", "tools")`。
