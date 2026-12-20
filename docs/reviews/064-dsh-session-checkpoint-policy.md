# PLAN-064 独立复审报告 · `@deepseek-ai/dsh-session-checkpoint-policy`

- **复审结论**：`PASS`（`blocking_findings: 0`，`non_blocking_findings: 4`）
- **复审基线**：分支 `plan-064-dev` @ `c04607d`（对比 `main` @ `4c549a5`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/session/session-checkpoint-policy/src/index.at`（1/1 源文件）、`tests/session_checkpoint_policy.spec.at`、`upstream/dsh.lock`、`upstream/maps/packages/session/session-checkpoint-policy/src/index.toml`、`tools/dsh/probes/session-checkpoint-policy{,-types}.ts`、`tools/dsh/verify.py`、`tests/test_dsh_064_session_checkpoint_policy.py`
- **独立复审会话**：`c3bb697d-b599-460e-9dd6-0b5703c9c2d8`（只读 `self` subagent）

## 复核摘要

1. **逐行语义等价**：
   - `name`（`"session-checkpoint-policy"`）、`session_checkpoint_policy_inject()`（`["llm", "sessionPersistence", "sessions", "tools"]`）、`apply(ctx)` 与 `create_session_checkpoint_policy_plugin()`（无 `default`）与上游一致。
   - `llm/stream`：严格区分 `TAG_UNDEFINED`（不把 `null` 当 `undefined`）；`sessions.get` 同步以 `sessions` 为 `this` 调用；`scp_after_checkpoint` 延迟 `ctx.sessions.flush(session)` 至首次 `.next()`；flush 拒绝时置 `closed = true` 且 fail-closed 不调用 `next()`；`scp_open_inner_next` 二次检查 `closed` 并捕获同步抛错。
   - `tools/execute`：`agent === undefined || parent !== undefined` 跳过检查点；始终返回 Promise（属性访问 / `flush` / `next` 同步抛错均转为 rejected Promise）；flush 完成后再检查 `signal.aborted` 并返回精确 `aborted_before_dispatch_result()`（含 `TOOL_ABORTED_BEFORE_DISPATCH`）；flush 拒绝直接传播且不调用 `next()`。
   - `agent/pre-step`：等待 `ctx.sessions.flush(agent.session)` 完成后调用 `next()`；同步抛错安全转为 rejected Promise。
   - 代理与反射：`proxy_get` / `proxy_apply` 全覆盖（零 `prop_own_value`），`plugin_apply` 从 `pctx_js.reflect._root_id` 读取根 ID（零 `fiber.root_id`）。
2. **纯净度与仓库约定**：零 `.rs`、零 `use.rs`、零 `extern "C"`、全部跨包导入仅经 `<pkg>.index.*` 桶入口、`ScpCb`/`SpecCb` 均仅 2 字段、具名 `TAG_*` 常量对齐 `vendor/cosmokit/src/misc.at:5-19`、全部 10 个改动文件 LF-only（`0` CRLF）。
3. **验证证据**：
   - `dsh.lock` 与上游 `9c2670d3` 精确 blob 一致（`package.json` `3498dede...`、`src/index.ts` `0fc456eb...`、`tests/session-checkpoint-policy.spec.ts` `32efe569...`）。
   - `compare 064`（`cmp064_r3`）：`vitest=11/11`（`pending=0`）、`type_probe=0`、`auto_cases=4`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`a2r_dispatches=1`、`legacy_dispatches=0`、`ts_resolved_imports` 覆盖 `packages/session/session-checkpoint-policy/src/index.ts`。
   - `test_dsh_064_session_checkpoint_policy.py`：`3/3 OK`（1058.301s，含 2 项负控 + 4 项语义变异）。
   - `test_dsh_011_verify_contract.py`：`4/4 OK`（165.018s）。
   - 跨计划回归：`063`/`062`/`061`/`060`/`058`/`056`/`054`/`052`/`048` 全部 PASS。

## 发现清单

### Blocking（0 项）

无。

### Non-Blocking（4 项）

- **[N1]** 预存 scratch 文件 `src064_r3/source-check.json` 中 `target_test_sha256` 为旧哈希（`7a429325...`），已提交的 `session_checkpoint_policy.spec.at` 与 `cmp064_r3/compare-receipt.json` 均为最终哈希（`ce91bb26...`）；`test_dsh_064_session_checkpoint_policy.py` 与合入后复验均重新执行 `check-source`。
- **[N2]** `iter_next` 第 2 步起捕获同步抛错时未置 `closed = true`，且 `iter_return`/`iter_throw` 调用 `inner.return`/`inner.throw` 未包裹 `try/catch` → `promise_reject` / `promise_resolve`；仅对非标准异步迭代器有差异。
- **[N3]** `scp_gp` 对 `undefined`/`null` 做了容错软化，若无类型调用方传入缺失 `exec.signal` 或 `payload.agent` 会返回 `false`/`undefined` 而非以 `TypeError` 拒绝；强类型契约下不会触发。
- **[N4]** 双端探针未直接追踪 `!('default' in cp)` 与 `iter_return`/`iter_throw` 委托（`vitest` 已直接验证 `'default' in checkpointPolicy === false` 及 `Loader.unwrapExports`）。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 4
```
