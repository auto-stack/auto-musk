# PLAN-139 · `@deepseek-ai/dsh-tool-ask-user` 用户问答工具插件（**2/2 完整包**，闭合 `packages/interaction/` **5/5**）

- **状态**：已完成并归档（2026-12-27）
- **基线提交**：`b3cc0c1`（`main`）
- **实施提交**：`a721b04`（`plan-139-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `056`, `058`, `097`

## 目标

移植 `@deepseek-ai/dsh-tool-ask-user` 全部 2 个源码文件（`src/index.ts`、`src/timed.ts`），闭合 `ask_user_question` 双模式（`legacy` / `timed`）工具定义、`Config` schema（`timeout` 为 `-1 | integer 1..2147483` 默认 `120`）、`TIMED_WAIT_PARAMETER`、`oneOf` 输出 schema、`pendingNotice`、重复问题 ID 校验、选项浅拷贝与答案数组分离。完成后 **`packages/interaction/` 达成 5/5 闭合**（`commands`、`permission-presets`、`user-approval`、`user-questions`、`tool-ask-user`）。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/interaction/tool-ask-user/pac.at`
   - `packages/interaction/tool-ask-user/src/{timed,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/interaction/tool-ask-user/src/{index,timed}.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."139"]` + 1 条 `[[leaves."139".scc_peer_sources]]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["139"]`（`expected_vitest_count=24`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-tool-ask-user{,-types}.ts`
   - `packages/interaction/tool-ask-user/tests/dsh_tool_ask_user.spec.at`
   - `tests/test_dsh_139_tool_ask_user.py`（含 5 项语义变异）

## 验收结果

- `check-source 139`：PASS（`manifests=397 vendor=9 symbols=6`）
- `compare 139`：PASS（`vitest=24/24 auto_cases=4 traces=8 bin_sha256=41e7c9168ecbf578`）
- `tests.test_dsh_139_tool_ask_user`：`Ran 4 tests in 1219.005s OK`（5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 3`
