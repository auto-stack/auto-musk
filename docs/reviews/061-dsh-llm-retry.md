# PLAN-061 独立复审报告 · `@deepseek-ai/dsh-llm-retry` 提供商路由的模型请求重试策略（整包闭合 3/3）

- **复审结论**：**`PASS`**（第 2 轮独立复审；第 1 轮发现 1 项阻塞问题，已在 `dcae241` 修复并通过复验）
- **blocking_findings**：`0`（R1: `1` → R2: `0`）
- **non_blocking_findings**：R1 `5`（其中 `[N1]`/`[N2]` 已在 `dcae241` 一并修复）→ R2 `3`（低影响非阻塞记录）
- **被审提交**：基线 `6b27203` + R2 修复 `dcae241`（分支 `plan-061-dev`，worktree `D:/autostack/.wt/musk-061/auto-musk`，基于 `main` @ `5c8cfa3`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：
  - R1：`PLAN-061 Independent Reviewer`（`fa94ab08-f60a-48bf-b548-6142b63210b4`，只读，`VERDICT: FAIL`，`blocking_findings: 1`，`non_blocking_findings: 5`）
  - R2：`PLAN-061 Independent Reviewer R2`（`69300e01-6270-4083-8124-e8d6419a8250`，只读，`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 3`）

## R1 阻塞问题与 R2 修复核验

1. **`packages/llm/llm-retry/src/index.at:887` (`[B1]`)**：`apply()` 在配置非法时同步抛错而非返回 rejected `Promise<void>`（上游 `export async function apply(...)`），且 `packages/llm/llm-retry/tests/llm_retry.spec.at:115-141` 使用 `await_err_msg_sync_or_p` 掩盖了该差异。
   - **修复（`dcae241`）**：通过 `cordis.index.promise_reject` 桶入口导入，以 `try/catch` 包裹 `validate_config(cfg)` 与同步注册逻辑（`internals.random`、`sp.register`、`reg_raw.then`、`ctx.on`、`ctx.effect`），在同步抛错时返回 `promise_reject(setup_err)`；将 `llm_retry.spec.at` 的 `await_err_msg_sync_or_p` 替换为 `await_err_msg_async`，严格断言返回值为 thenable（`then.tag() == TAG_FUNC`）且以 rejected Promise 结束。
- **一并修复的 R1 非阻塞项**：
  - `on_request_error`（`[N1]`）：将 `is_nullable(policy)` 收紧为 `policy.tag() == TAG_UNDEFINED`（严格对齐 `policy === undefined`），并以 `try/catch` 包裹 `lr_call_0(next_fn, JsVal.of_undefined())`，同步抛错时返回经 `lr_track` 追踪的 `promise_reject(next_err)`。
  - `recover_after_ready`（`[N2]`）：`always` 模式下 `next()` 同步抛错时，通过 `promise_then(promise_resolve(ds), lr_mk_cb("recover_after_always_downstream", dctx), JsVal.of_undefined())` 派发至 microtask，对齐上游 `await settleDownstream(next)` 边界。
  - **死代码清理**：移除 `index.at` 中不再使用的 `list_of_1`，移除 `llm_retry.spec.at` 中未使用的 `use cordis.index.take_thrown_val`。

## 已核验通过项

- **上游指纹与延迟集合**：`package.json`（`a4abc5ed…`）、`brand.ts`（`41682cc9…`）、`types.ts`（`e78026cb…`）、`index.ts`（`45fa11c5…`）、`retry.spec.ts`（`b3c563fb…`）均与冻结 RC5 精确一致；`scc_deferred_sources = []`（闭合 `3/3`）。
- **语义对齐**：`brand.at`、`types.at`、`validate_config` 错误文案、`retry_policy_key`、`retry_state_key`、`lr_cancellable_delay`（预取消、`<= 0`、竞态守卫、监听清理与 `dl.dispose()`）、`lr_parse_state`、`llmRetry` 投影 `init`/`apply`（幂等与重置）、`always`/`normal` 双分支、精确 `logger.warn` 格式、`retryId` 复用、`llm/retry` 与 `llm/retry-started` 顺序、`active` 追踪与 `promise_finally`、`save_proj_handle` 返回 `undefined`（对齐 `Promise<void>`，避免 Cordis `Invalid effect`）、`ctx.effect` 返回清理回调并在卸载时排空快照、`plugin_apply` 提取 `_root_id` 均与上游逐行核验一致。
- **纯净度与约定**：零 `.rs`、零 `use.rs`、零 `extern "C"`、零 CRLF；全部跨包 `use` 仅走 `<pkg>.index.*`；`LrCb` 与 `SpecCb` 均为 2 字段；全部 `TAG_*` 常量对齐 `vendor/cosmokit/src/misc.at:5-19`；全部 19 个回调 op 名称与 `lr_dispatch` 一一匹配。
- **已核验收据**：
  - `check-source 061`（`dcae241`）：PASS（`manifests=397`, `vendor=9`, `symbols=7`）。
  - `compare 061`（r7，`dcae241`）：PASS（`vitest=46/46`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=None`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=804e61721b031ca1`, 运行时 `ts_resolved_imports` 覆盖 `brand.ts`、`index.ts`；纯类型文件 `types.ts` 由 `type_probe` 校验通过）。
  - `tests/test_dsh_061_llm_retry.py`（`dcae241`）：`Ran 3 tests in 1155.916s — OK`（含 2 负控 + 4 语义变异全杀）。
  - `tests/test_dsh_011_verify_contract.py`（基线 `6b27203`）：`4/4 OK`（202.361s）。
  - 跨期回归（基线 `6b27203`）：`060`（479/479）、`059`（28/28）、`056`（28/28）、`053`（81/81）、`052`（475/475）、`048`（139/139）、`036`（102/102）、`027`（`skip(probe)`）全绿。

## 非阻塞观察（R2 `non_blocking_findings`）

1. `[N3]` `packages/llm/llm-retry/src/index.at:303-314`：`lr_random_sample` 在缺失 `internals.random` 时的回退值取自 `random_uuid()` 首十六进制位（16 个离散桶，而非全精度 `Math.random()`）。
2. `[N4]` `packages/llm/llm-retry/src/index.at:342-345`：`local_delay` 将负指数（`retry < 1`）钳制为 `0`（在正常重试链 `retry >= 1` 中不可达）。
3. `[N5]` `packages/llm/llm-retry/src/index.at:604,238-258`：`proj_apply` 通过 `lr_as_int_or_zero` 比较 `retry`（超过 int32 范围回落 0），`lr_str_gt` 按 Unicode 码点排序（ASCII/BMP 与 UTF-16 代码单元一致）。
