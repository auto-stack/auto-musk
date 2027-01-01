# PLAN-267 独立复审：`@deepseek-ai/dsh-command-goal`

- **计划**: `PLAN-267`（整包闭合 1/1）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **复审结论**: **PASS（0 阻塞项）**

## 复审轮次

### Round 1（基线 `b0bb287`，`VERDICT: FAIL`）
- 复审子代理：`71b9a430-20c8-43e6-852b-df6f74449b74`
- 发现 1 个阻塞项：变异 #2（`wrong_edit_prefix_slice`）将 `"EDIT   Updated feature"` 的 `slice(4)` 改为 `slice(5)` 仍为空格，被 `cg_trim()` 吞掉属等价变异。

### Round 2（修复基线 `42620e7`，`VERDICT: PASS`）
- 复审子代理：`56e77658-f93b-4340-99c2-42d45da723af`
- 变异 #2 改为 `slice(4)` → `slice(3)`（保留 `'T'`，严格击杀）。
- 移除 `cg_is_goal_error` 中宽松的 `err.name === "GoalError"` 回退，仅走严格原型链校验（`js_goal_error_proto()`）。
- `cg_dispose` 改为幂等调用；清理 `dsh_command_goal.spec.at` 死代码；`index.toml` 补齐 `ascii_whitespace_and_case` gap。
- 0 `.rs`、0 禁用词、全 LF、0 阻塞项。

## 验证记录
- `check-source 267`: PASS (`manifests=397 vendor=9 symbols=3`)
- `compare 267`: PASS (`vitest=13/13 auto_cases=3 traces=3 bin_sha256=65405348f6cc6385`)
- `unittest tests.test_dsh_267_command_goal`（`42620e7`）：**`Ran 4 tests in 1976.824s — OK`**（5/5 逻辑变异以严格 `TS vs Auto divergence` 击杀）。

## Rebase 映射（`git rebase main`，合入 `PLAN-226 @ d2bf5cb` 之上）
- `b0bb287` → `187e6bd`（仅 `verify.py`/`dsh.lock` 上下文随 `PLAN-226` 平移）
- `42620e7` → `2675fe9`（`=` 等价）
- `40e98a3` → `1ffe50d`（本提交追加映射后 `--amend`）
