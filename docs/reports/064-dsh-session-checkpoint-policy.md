# PLAN-064 交付报告 · `@deepseek-ai/dsh-session-checkpoint-policy`

- **状态**：已完成并经独立复审通过（`VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-session-checkpoint-policy`（整包闭合 `1/1`；`scc_deferred_sources = []`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/064-dsh-session-checkpoint-policy.md) · [复审](../reviews/064-dsh-session-checkpoint-policy.md) · [映射](../../upstream/maps/packages/session/session-checkpoint-policy/src/index.toml)

## 交付内容

- `packages/session/session-checkpoint-policy/pac.at`：纯 Auto 包定义，依赖 `cosmokit`、`schemastery`、`cordis`、`dsh_tools`。
- `packages/session/session-checkpoint-policy/src/index.at`：镜像 `packages/session/session-checkpoint-policy/src/index.ts`（blob `0fc456eb08853b9fe54d0bf9ca3a26c05b4413cf`）：
  - `name`、`session_checkpoint_policy_inject()`、`aborted_before_dispatch_result()`、`apply(ctx)`、`create_session_checkpoint_policy_plugin()`。
  - `llm/stream` 惰性异步检查点、`tools/execute` 顶层检查点与取消/嵌套分流、`agent/pre-step` 检查点。
  - 复用 `dsh_tools.index.TOOL_ABORTED_BEFORE_DISPATCH` 与 `cordis.index.sym_async_iterator`，全部代理访问经 `proxy_get` / `proxy_apply`。
- `packages/session/session-checkpoint-policy/tests/session_checkpoint_policy.spec.at`、`tools/dsh/probes/session-checkpoint-policy{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`、`upstream/maps/packages/session/session-checkpoint-policy/src/index.toml`、`tools/dsh/verify.py`（`PLAN_SPECS["064"]`）、`tests/test_dsh_064_session_checkpoint_policy.py`。

## 验证结果

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 064` | PASS（`manifests=397`, `vendor=9`, `symbols=3`, `scc_deferred_sources=[]`） |
| `verify.py compare 064`（基线 `c04607d`） | PASS（`vitest=11/11`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=3a84c49b44df0ddf`） |
| `tests/test_dsh_064_session_checkpoint_policy.py` | `3/3 OK`（1058.301s；含 2 项负控 + 4 项语义变异） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（165.018s） |
| 跨计划回归（`063`/`062`/`061`/`060`/`058`/`056`/`054`/`052`/`048`） | 全部 PASS（`3/3`, `147/147`, `46/46`, `479/479`, `208/208`, `28/28`, `18/18`, `475/475`, `139/139`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 4`） |

## 排障记录

1. `upstream/dsh.lock` 初版将 `@deepseek-ai/dsh-tools` 误列进 `expected_type_imports`（实为静态运行时导入 `TOOL_ABORTED_BEFORE_DISPATCH`），修正后 `check-source 064` 通过。
2. `src/index.at` 将 `rv.tag() == 3` 字面量替换为具名常量 `TAG_INT = 3`。
3. 双端探针初版仅注册 `FakeSessions` 而未注册 `inject` 其余三项服务（`llm`, `sessionPersistence`, `tools`），导致 Cordis 将策略 fiber 挂起未执行 `apply()`；补齐三项桩服务后全部 4 用例跑通。
4. Auto 探针 `case_2` 传参 `"ok"` 同时用作 `next:<label>` 与 `chunk:<label>`，导致与 TS 探针 `"next:live"` 不一致；给 `mk_next_stream_box` 拆分 `next_label` 后 `compare 064` 零差异通过。

## 后续遗留（非阻塞）

见[复审报告](../reviews/064-dsh-session-checkpoint-policy.md) `[N1]`–`[N4]`。
