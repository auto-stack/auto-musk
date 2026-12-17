---
plan: PLAN-028
plan_id: PLAN-028
plan_revision: 1
stage: review
task_id: T-06
commit: 56d6cc4cdf3d5ddffb0b6faafb64741069527f6a
reviewed_commit: 56d6cc4cdf3d5ddffb0b6faafb64741069527f6a
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 2
reviewer: Independent Reviewer
reviewed_at: 2026-12-17
---

# PLAN-028 独立复审报告 · Loader 配置表达式求值、插值与 Volatile 原始比较

> **复审结论**：**`outcome: pass`**（第 2 轮复审提交 `56d6cc4cdf3d5ddffb0b6faafb64741069527f6a`，`blocking_findings: 0`，`non_blocking_findings: 2`；第 1 轮复审提交 `420ef18` 曾检出 1 项阻塞缺陷 `[B-01]`，已修复并重新通过全部独立复验）。

- **Plan**：[028-dsh-loader-config-diff.md](../plans/archived/028-dsh-loader-config-diff.md)
- **Worktree**：`D:/autostack/.wt/musk-028/auto-musk`（分支 `plan-028-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`：`vendor/loader/src/config/utils.ts` blob `8e28be0c4c58b716fd99ff869b3f864080a2ff16`、`vendor/loader/src/config/diff.ts` blob `e97d53e5adeaa0fce38927a6d3b321148c3b0ab3`、`scripts/loader-config-diff.spec.ts` blob `0cd0a3eb508994657a5589fd2ac030071e2448fd`）

---

## 1. 两轮独立复审摘要

| 轮次 | 待审提交 | 结论 | 关键发现与处置 |
|---|---|---|---|
| 第 1 轮 | `420ef1819e5f219c089abeb75d80fa54bb01181b` | `fail` (`blocking_findings: 1`, `non_blocking_findings: 3`) | 独立 `$env:TEMP` 外部消费者复现 `[B-01]`：`evaluate(ctx, "user && user.name")`（`user=null`）在未短路 RHS 触发 `trap:LangError`；另有 `[NB-01]` 边界求值细节、`[NB-02]` 静态计数占位、`[NB-03]` 仅查自有 `'~standard'` 属性 |
| 第 2 轮 | `56d6cc4cdf3d5ddffb0b6faafb64741069527f6a` | `pass` (`blocking_findings: 0`, `non_blocking_findings: 2`) | 验证 `git diff 420ef18..56d6cc4`：全链路传递 `do_eval bool` 实现 `&&`/`||`/`??`/`?:` 真短路、补全空字符串/`-Infinity`/`0/0`/字符串转数值/宽松相等 coerce 及混用 `||`+`??` `SyntaxError`、`is_schemastery` 改为 `get_prop("~standard")` 原型链读取，且双端探针均已补充短路实测轨迹 |

---

## 2. 纯 Auto、桶边界与卫生检查

1. **禁止项扫描**：`vendor/loader/` 下 `use.rs` 0 匹配、`extern "C"` 0 匹配。
2. **跨包桶边界**：[`vendor/loader/pac.at`](../../vendor/loader/pac.at) 声明 `cosmokit`、`schemastery`、`cordis`；[`config_utils.at`](../../vendor/loader/src/config_utils.at) 与 [`config_diff.at`](../../vendor/loader/src/config_diff.at) 全部跨包 `use` 导入均严格经 `cosmokit.index.*` 与 `schemastery.index.*`。
3. **`wt-guard`**：`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-028/auto-musk` -> `wt-guard: clean — D:\autostack\.wt\musk-028\auto-musk 下无任何 reparse point`（退出码 0）。
4. **`[gaps]` 如实披露**：[`upstream/maps/vendor/loader/src/config/utils.toml`](../../upstream/maps/vendor/loader/src/config/utils.toml) 准确披露纯 Auto 无运行时 `new Function` JIT，列明表达式求值能力与拒收语句关键字/任意函数调用/闭包边界。

---

## 3. 遗留非阻塞项（`2`）

1. **`[NB-02]` 测试计数占位**：[`vendor/loader/tests/config_diff.spec.at`](../../vendor/loader/tests/config_diff.spec.at) 中 `validate_calls = 0`、`normalize_calls = 0`、`other_calls = 0` 为局部变量以匹配 TS 探针 JSON 字段；代码走查确认 `config_diff.at` 从不执行 schema 回调或 `Schema.call`。
2. **`[NB-04]` 混用 `&&` 与 `??`**：[`config_utils.at`](../../vendor/loader/src/config_utils.at#L720-L763) 的 `parse_or` 拒绝无括号 `1 || 2 ?? 3`，但未跨层阻断 `1 && 2 ?? 3`，属轻微语法严格度差异。

---

## 4. 第 2 轮独立验证实测记录（基于 `56d6cc4`）

| 检查项 | 退出码 | 实测输出摘要 |
|---|---|---|
| `python -B tools/dsh/verify.py check-source 028 --repo D:/github/deepseek-harness --out-dir $env:TEMP/rev-028-src` | `0` | `check-source PASS plan=028 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=8` |
| `python -B tools/dsh/verify.py compare 028 --repo D:/github/deepseek-harness --out-dir $env:TEMP/rev-028-cmp` | `0` | `compare PASS plan=028 vitest=11/11 auto_cases=4 traces=8 bin_sha256=257b934dcca0095a`；`vitest_total_count=11`、`vitest_pending_count=0`、`first_diff=null`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS\|4` |
| `python -B -m unittest -v tests/test_dsh_028_loader_config_diff.py` | `0` | `Ran 4 tests in 1044.094s OK`（`check-source` + 3 负控、`compare` 11/11 + 8 traces、4 项语义变异负控、`tsc`/Auto 跨包正反例） |
| 独立 `$env:TEMP` 外部 Auto 消费者（正反例） | `0` | 正例验证 `user && user.name` (`user=null` -> `null`)、`user ? user.name : 'anon'`、`cfg \|\| cfg.fallback`、`zero ?? alt.bad`、`-Infinity`、`0/0` (`NaN`)、`1 == '1'`、继承 `~standard` (`vendor: 'other'`) 输出 `EXT_R2_POS_OK` (`engine="a2r"`, `legacy_dispatches=0`)；反例 `evaluate({}, "1 \|\| 2 ?? 3")` 触发 `trap:LangError`；所有临时目录已清理 |
