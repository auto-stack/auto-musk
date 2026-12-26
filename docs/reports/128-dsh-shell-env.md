# PLAN-128 交付报告 · `@deepseek-ai/dsh-shell-env`（**2/2 完整包**）

- **交付日期**：2026-12-26
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-128-dev` @ `c127381`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[128-dsh-shell-env.md](../reviews/128-dsh-shell-env.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/error.ts` | `cd320b4971491a4ea43a442a7568c532c3cac41d` | `src/error.at` |
| `src/index.ts` | `ee84bf764b41ab0859bcce37907c4a5c20d6add6` | `src/index.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 128` | PASS（`manifests=397 vendor=9 symbols=7`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 128` | PASS（`vitest=13/13 auto_cases=4 traces=8 bin_sha256=49d1245683cf59c0`） |
| 完整单测 + 变异击杀 | `python -B -m unittest -v tests/test_dsh_128_shell_env.py` | `Ran 4 tests in 1504.618s OK`（5/5 变异击杀） |

## 执行期间修复

1. `src/error.at`：移除未使用的空结构体 `SeeCtorCb` 与常量 `TAG_STR`。
2. `src/index.at`：`delete_key` → `delete_own`；`char_code_at(...)` → `char_at(...).to_codepoint()`；全局 `Str` 改为 `_se_runtime_box List<JsVal>` + `se_exec_path()` 规避 rustc 不稳定 `.as_str()`；新增 `se_dirname` 在无反斜杠输入下保留 POSIX `/`（对齐 Node Windows）。
3. `tests/dsh_shell_env.spec.at` 与 `tools/dsh/probes/dsh-shell-env.ts`：`case_4` 改为 `constructor.same_ref(js_shell_env_registry_ctor())` 穿过 Cordis Proxy 校验类身份；TS 探针移除不存在的 `packages/session/session/src/index.ts` 导入。
