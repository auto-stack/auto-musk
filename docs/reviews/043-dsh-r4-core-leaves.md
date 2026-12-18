---
plan: PLAN-043
plan_id: PLAN-043
plan_revision: 1
stage: review
task_id: T-06
commit: 38608aa3eef27a208a74c6ac7c32645966dce677
reviewed_commit: 38608aa3eef27a208a74c6ac7c32645966dce677
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 2
reviewer: Independent Reviewer (0f5d6c2d-20d3-42d9-b647-55366bd1a384)
reviewed_at: 2026-12-18
---

# PLAN-043 独立复审报告 · R4-A 核心叶子四件套（`crypto` / `timeout` / `scope` / `deepseek-llm-api-extensions`）

> **复审结论**：**`outcome: pass`**（首轮独立只读复审于提交 `38608aa3eef27a208a74c6ac7c32645966dce677` 一次通过：**`blocking_findings: 0`**，**`non_blocking_findings: 2`**）。

- **Plan**：[043-dsh-r4-core-leaves.md](../plans/archived/043-dsh-r4-core-leaves.md)
- **Worktree**：`D:/autostack/.wt/musk-043/auto-musk`（分支 `plan-043-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-util-crypto`（`src/index.ts`, 41L）、`@deepseek-ai/dsh-timeout`（`src/index.ts`, 212L）、`@deepseek-ai/dsh-scope`（`src/{index,store}.ts`, 204L + 267L）与 `@deepseek-ai/dsh-deepseek-llm-api-extensions`（`src/{types,index}.ts`, 59L + 144L），共 4 包 6 源文件全部收敛（`scc_deferred_sources = []`），对应 5 份 Vitest 规格实测 **`60/60`** 通过、`0` 跳过。

---

## 1. 复审核查要点

1. **Git 基线与工作树洁净**：
   - 复审基线 `38608aa3eef27a208a74c6ac7c32645966dce677`（25 files changed, 5551 insertions），复审前后 `git status --short` 均为空；`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-043/auto-musk` 输出 `clean`。
   - [`upstream/dsh.lock`](../../upstream/dsh.lock) `[leaves."043"]`（主入口 `packages/core/scope/src/index.ts`、`scc_shared_targets = ["packages/core/scope/src/core.at"]`、5 条 `scc_peer_sources`、`scc_deferred_sources = []`）与 6 份 TOML 映射（共 `30` 符号、`rust_ffi = false`）一致。
2. **源码 1:1 语义核验**：
   - [`packages/util/crypto/src/index.at`](../../packages/util/crypto/src/index.at)：`bytes_to_base64`（48 字节分组 + $O(n \log n)$ 树形归并 `join_chunks_tree`，覆盖空数组、0..255 二进制及 `>0x8000` 多块输入）与 `random_uuid`（RFC 9562 §5.4 第 6/8 字节版本与变体掩码、`8-4-4-4-12` 格式、无溢出双 31 位 LCG 流及可注入 `crypto_set_rng`）。
   - [`packages/util/timeout/src/index.at`](../../packages/util/timeout/src/index.at)：`TimeoutReason` 品牌错误、`MAX_TIMER_DELAY_MS`、`clamp_timeout`、`deadline`（含 `<= 0` 转发、`assert_timer_delay` 上下界、`[Symbol.dispose]` 幂等清理）、`idle_watchdog`（`outstanding`/`disposed`/`pulse()` 守卫、仅单次挂起定时、挂起迭代器超时拒绝）、`timeout_of` 及纯 Auto `AbortController`/`AbortSignal`/`abort_signal_any` 与确定性虚拟时钟队列。
   - [`packages/core/scope/src/{core,store,index}.at`](../../packages/core/scope/src/index.at)：经 `core.at` -> `store.at` -> 纯 `pub use` 桶 `index.at` 拆解 `index.ts` <-> `store.ts` 运行环；核验 `bind_scope_parent` 环检测与唯一绑定 `rebind`、`create_scope`/`quiesce_fiber_loop`、`scope_of` 派生继承、`scope_target` 合并 `base[Context.filter]` 并保留 `this === base` 与上行链过滤、`NamedEntries`/`AnonymousEntries` 表排空世代隔离迭代器与幂等 undo，以及 `ScopedLayers` 非创建 `peek`、链序 `merge` 与 Cordis `ctx.effect` 异常/通知失败完整回滚。
   - [`packages/llm/deepseek-llm-api-extensions/src/{types,index}.at`](../../packages/llm/deepseek-llm-api-extensions/src/index.at)：`DeepSeekLlmApiExtensionRegistry` Cordis 服务（`provide = "deepseekLlmApiExtensions"`）、trimmed 非空与去重 `register`、`abortable` 并发 `prepare`、`assert_cloneable_tree` + `clone` + 循环安全 `freeze_json_recursive`、null-prototype 冻结 `fields` 袋、非取消首错警告去重、保留原始 `this` 的幂等 `accept()` 及 `allSettled` 单错原样抛出 / 多错 `AggregateError`。
3. **纯 Auto 与禁止项扫描**：
   - `packages/` 与 `vendor/` 下 0 `.rs`、0 `use.rs`、0 `extern "C"`；全部跨包 `use` 严格经由 `.index.*` 桶；全部 `JsCallable` 实现均不超过 2 字段（`op Str`, `data JsVal`）；`tools/dsh/`、`tests/`、`vendor/`、`packages/` 中 0 处 `A2X_RT_BUDGET` / `RUST_MIN_STACK` / `/STACK:` 绕过。

---

## 2. 复审实测结果（于提交 `38608aa3eef27a208a74c6ac7c32645966dce677` 基线）

- `python -B tools/dsh/verify.py check-source 043 --repo D:/github/deepseek-harness`：PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=30`）。
- `python -B tools/dsh/verify.py compare 043 --repo D:/github/deepseek-harness`：PASS（`vitest=60/60`, `vitest_pending=0`, `exits.type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=e1e5912cc7e7ea68`）。
- `python -B -m unittest tests/test_dsh_043_r4_core_leaves.py -v`：`Ran 3 tests in 515.445s — OK`。

---

## 3. 非阻塞记录（`non_blocking_findings: 2`）

1. `packages/util/timeout/src/index.at:522`（`deadline`）：`timeout_ms.is_finite_number() && timeout_ms.as_f64() <= 0.0d` 会使 `-Infinity` 落入 `assert_timer_delay` 抛出错误，而非按 JS `if (timeoutMs <= 0)`（`packages/util/timeout/src/index.ts:107`）走无定时器分支（有效正/零/有限负延时均无影响）。
2. `packages/llm/deepseek-llm-api-extensions/src/index.at:73-89`（`quote_json_str`）：当前转义 `"` 与 `\`，未转义全部 JSON 控制字符（`\n`/`\r`/`\t` 等）；若扩展字段名包含控制字符（非合法标识符），错误文案字面格式略异于 `JSON.stringify`。
