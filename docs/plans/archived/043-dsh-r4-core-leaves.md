---
plan_id: PLAN-043
status: completed
feature_name: R4-A Core Leaves (crypto, timeout, scope, deepseek-llm-api-extensions)
author: [Antigravity]
created_at: 2026-12-18
updated_at: 2026-12-18
plan_revision: 1
current_step: 5
total_steps: 5
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-043 · R4 核心叶子四件套（`crypto` / `timeout` / `scope` / `deepseek-llm-api-extensions`）

## 0. 变更摘要

R4-A 首片，按冻结基线 `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）以纯 Auto 原生交付 R4 四组零上游外部循环的基础包（共 4 包、6 份上游源文件、`scc_deferred_sources = []`）：

1. **`packages/util/crypto`（`@deepseek-ai/dsh-util-crypto`）**：
   - `packages/util/crypto/src/index.ts`（blob `cfb55b57a5d868974b17a478902d98813eea5906`，41L）-> `packages/util/crypto/src/index.at`
   - 导出：`bytes_to_base64`（RFC 4648 分块兼容、空数组/0..255/`>0x8000` 多块 O(n) 编码）与 `random_uuid`（RFC 9562 v4 UUID 字节与版本/变体掩码）。
2. **`packages/util/timeout`（`@deepseek-ai/dsh-timeout`）**：
   - `packages/util/timeout/src/index.ts`（blob `5d3dcfe2a2d6fc12d8d081dd4b05ea324b9d2761`，212L）-> `packages/util/timeout/src/index.at`
   - 导出：`MAX_TIMER_DELAY_MS`、`TimeoutReason`、`clamp_timeout`、`deadline`、`idle_watchdog`、`timeout_of`，以及纯 Auto `TimeoutAbortController` / `TimeoutAbortSignal` / `abort_signal_any` 与确定性虚拟时钟调度器。
3. **`packages/core/scope`（`@deepseek-ai/dsh-scope`）**：
   - `packages/core/scope/src/index.ts`（blob `ef64440ac4c4aa579cc95898a467a91ff76bc4c3`，204L）+ `packages/core/scope/src/store.ts`（blob `3b40693c8282782cbd847a4556aef9affe64a6ae`，267L）
   - 通过 `core.at` -> `store.at` -> 纯桶 `index.at` 拆解 `index.ts` <-> `store.ts` 同包循环，交付：`bind_scope_parent`（环检测与单次绑定/rebind）、`scope_parent_of`、`scope_chain_of`、`create_scope`（`quiesce_fiber` 幂等等待与 `rawDispose`）、`scope_of`、`scope_target`（合并 base filter 并保留 receiver、事件向上继承祖先）、`is_scope_carrier`、`carrier_key_of`、`NamedEntries`、`AnonymousEntries`（含表排空后世代隔离迭代器）、`ScopedLayers`（非创建 `peek`、链序合并 `merge`、Cordis effect 绑定、异常与通知失败完整回滚）。
4. **`packages/llm/deepseek-llm-api-extensions`（`@deepseek-ai/dsh-deepseek-llm-api-extensions`）**：
   - `packages/llm/deepseek-llm-api-extensions/src/types.ts`（blob `5ae15265aff339d9183925d74e63613850a25909`，59L）-> `types.at`
   - `packages/llm/deepseek-llm-api-extensions/src/index.ts`（blob `e1b065088e4a5a3afdcda543fdc6ad869c92534d`，144L）-> `index.at`
   - 导出：扩展契约类型与 `DeepSeekLlmApiExtensionRegistry`（Cordis Service、`effect` 作用域 `register` 与去重/校验、并发 `prepare` + `abortable` + `structuredClone` + 递归 `freezeJson` + 首错告警去重、保留 `this` 与幂等 `accept()` `allSettled` 单错原样抛出 / 多错 `AggregateError`）。

冻结 RC5（`9c2670d3bce5275e0d1610272958121af87787bb`）对应 5 份 Vitest 规格：
- `packages/util/crypto/tests/uuid.spec.ts`
- `packages/util/timeout/tests/timeout.spec.ts`
- `packages/core/scope/tests/scope.spec.ts`
- `packages/core/scope/tests/store.spec.ts`
- `packages/llm/deepseek-llm-api-extensions/tests/registry.spec.ts`

## 1. 目标与约束

- **纯 Auto 与零原生覆盖**：严禁 `.rs` / `use.rs` / `extern "C"`；跨包一律仅 `use <pkg>.index.*`；所有 `type ... as JsCallable` 保持最多 2 字段 `op Str` / `data JsVal`；不得在 `verify.py` / `tests/` / `packages/` / `vendor/` 引入 `A2X_RT_BUDGET`、`RUST_MIN_STACK` 或 `/STACK:`，在默认 Windows 1 MB 栈与 `16_777_216` WU 预算内运行通过。
- **验证资产**：新增 `upstream/dsh.lock` `[leaves."043"]`、6 份 `upstream/maps/` 符号映射、`tools/dsh/verify.py` `PLAN_SPECS["043"]`、双端探针 `tools/dsh/probes/r4-core-leaves{,-types}.ts`、`packages/core/scope/tests/r4_core_leaves.spec.at`（4 cases × 2 steps = 8 traces）与 `tests/test_dsh_043_r4_core_leaves.py`（包含 4 包桶导入消费与 4 项语义变异负控）。

## 2. 执行步骤与验收

1. **Step 1**：建立 `.wt/musk-043/auto-musk` 工作树与计划文档。
2. **Step 2**：依次实现 `util/crypto`、`util/timeout`、`core/scope`、`llm/deepseek-llm-api-extensions` 的 `pac.at` 与 `.at` 源码（含 `verify.py` / `dsh.lock` / 映射 / 双端探针 / 测试）。
3. **Step 3**：在工作树中跑通 `check-source 043`、`compare 043`、`tests/test_dsh_043_r4_core_leaves.py`、回归（`compare 026`/`027`/`042`、`test_dsh_011_verify_contract.py`）、纯净扫描与 `wt-guard.ps1`。
4. **Step 4**：提交基线并交由独立只读 `self` 复审直到 `VERDICT: PASS`（`blocking_findings: 0`）。
5. **Step 5**：发布复审报告与交付报告、更新 `docs/designs/014-native-harness.md` & `docs/roadmaps/native-harness.md`、归档 Plan、`wt-guard` -> `rebase main` -> `wt-guard` -> `--ff-only` 合回并复验 `main`。
