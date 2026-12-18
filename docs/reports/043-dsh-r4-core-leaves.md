# PLAN-043 交付报告 · R4 核心叶子四件套（`crypto` / `timeout` / `scope` / `deepseek-llm-api-extensions`）

> 2026-12-18。[归档 Plan](../plans/archived/043-dsh-r4-core-leaves.md) · [独立复审](../reviews/043-dsh-r4-core-leaves.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r4--核心能力协议底座session-v4llm-与-agent-loop)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-util-crypto`（1 源文件）、`@deepseek-ai/dsh-timeout`（1 源文件）、`@deepseek-ai/dsh-scope`（2 源文件）与 `@deepseek-ai/dsh-deepseek-llm-api-extensions`（2 源文件），对应 5 份 Vitest spec 合计 **`60/60`** 通过、`0` 跳过。
- **阶段定位**：**R4-A 首片**，交付后续 `typert/protocol`、`llm`、`session`、`agent` 与 `tools` 共同依赖的四组无下游环纯 Auto 基础包。

## 交付范围

- **纯 Auto 包 `packages/util/crypto/`**（[`pac.at`](../../packages/util/crypto/pac.at) · [`src/index.at`](../../packages/util/crypto/src/index.at)）：
  - `bytes_to_base64`（48 字节分块 + 树形合并 $O(n \log n)$ 编码，覆盖空数组、全字节与 `>0x8000` 多块输入）与 `random_uuid`（RFC 9562 v4 掩码 + 双 31 位 LCG 流与可注入 `crypto_set_rng`）。
- **纯 Auto 包 `packages/util/timeout/`**（[`pac.at`](../../packages/util/timeout/pac.at) · [`src/index.at`](../../packages/util/timeout/src/index.at)）：
  - `TimeoutReason`、`MAX_TIMER_DELAY_MS`、`clamp_timeout`、`deadline`、`idle_watchdog`、`timeout_of`，以及纯 Auto `AbortController` / `AbortSignal` / `abort_signal_any` 与按时序排队的确定性虚拟时钟调度。
- **纯 Auto 包 `packages/core/scope/`**（[`pac.at`](../../packages/core/scope/pac.at) · [`src/core.at`](../../packages/core/scope/src/core.at) · [`src/store.at`](../../packages/core/scope/src/store.at) · [`src/index.at`](../../packages/core/scope/src/index.at)）：
  - 以 `core.at` → `store.at` → 纯桶 `index.at` 拆解 `index.ts` ↔ `store.ts` 同包环，交付 `bind_scope_parent`/`scope_parent_of`/`scope_chain_of`/`create_scope`/`scope_of`/`scope_target`/`is_scope_carrier`/`carrier_key_of`、`NamedEntries`/`AnonymousEntries` 与 `ScopedLayers`（含世代分离迭代器、非创建 `peek`、链序 `merge` 与 Cordis `ctx.effect` 异常/通知失败回滚）。
- **纯 Auto 包 `packages/llm/deepseek-llm-api-extensions/`**（[`pac.at`](../../packages/llm/deepseek-llm-api-extensions/pac.at) · [`src/types.at`](../../packages/llm/deepseek-llm-api-extensions/src/types.at) · [`src/index.at`](../../packages/llm/deepseek-llm-api-extensions/src/index.at)）：
  - `DeepSeekLlmApiExtensionRequest`/`PreparedDeepSeekLlmApiExtension`/`DeepSeekLlmApiExtensionProvider`/`PreparedDeepSeekLlmApiExtensions` 等类型、`DeepSeekLlmApiExtensionRegistry` 服务（效应作用域 `register`、并发可取消 `prepare`、`structuredClone`+深冻结、null-proto `fields`、非取消首错告警去重、`this` 绑定 `accept()` 与 `allSettled` 单错/聚合错误结算）。
- **验证基建与对照产物**：[`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."043"]`）、6 份 TOML 映射（30 符号）、[`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["043"]`）、[`tools/dsh/probes/r4-core-leaves{,-types}.ts`](../../tools/dsh/probes/r4-core-leaves.ts)、[`packages/core/scope/tests/r4_core_leaves.spec.at`](../../packages/core/scope/tests/r4_core_leaves.spec.at) 与 [`tests/test_dsh_043_r4_core_leaves.py`](../../tests/test_dsh_043_r4_core_leaves.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | `scope.spec.ts`（11）、`store.spec.ts`（10）、`uuid.spec.ts`（4）、`timeout.spec.ts`（27）、`registry.spec.ts`（8） | **`60/60` 通过、`0` 失败、`0` 跳过** |
| **双端行为对照（TS RC vs Auto A2R）** | [`r4-core-leaves.ts`](../../tools/dsh/probes/r4-core-leaves.ts) vs [`r4_core_leaves.spec.at`](../../packages/core/scope/tests/r4_core_leaves.spec.at) | **`compare 043` PASS：`auto_cases=4, traces=8, first_diff=null`**（`exits.type_probe=0`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=e1e5912cc7e7ea68`） |
| **来源、单测、变异与负控** | [`test_dsh_043_r4_core_leaves.py`](../../tests/test_dsh_043_r4_core_leaves.py)、`wt-guard` | `check-source 043` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=30`）；全套 `unittest` **`3/3 OK`**（含 4 包语义变异负控与锁/桶越权检查）；零 `.rs`/`use.rs`/`extern "C"`、零 `A2X_RT_BUDGET`/`/STACK:`/`RUST_MIN_STACK`、`wt-guard` `clean` |
| **跨期回归** | `026`、`027`、`042`、`011` | `compare 026`（`12/12` + `8` traces）、`compare 027`（`skip(probe)` + `8` traces）、`compare 042`（`37/37` + `8` traces）与 `tests/test_dsh_011_verify_contract.py`（`4/4 OK`）全部通过 |

## 里程碑交接（R4-A 推进）

- 本片完成全部 4 组零下游依赖核心叶子包，交接下一片 **`PLAN-044`（`packages/typert/protocol` 8 文件）** 与 **`PLAN-045`（`packages/session/session-format` 8 文件）**。

## 提交记录（`plan-043-dev`）

| 提交 | 内容 |
|---|---|
| `38608aa` | `feat(dsh-043): port R4-A core leaves (crypto, timeout, scope, deepseek-llm-api-extensions)`（独立复审 `blocking_findings: 0` 通过） |
| 收尾文档提交 | T-06 独立复审报告（[`043-dsh-r4-core-leaves.md`](../reviews/043-dsh-r4-core-leaves.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/043-dsh-r4-core-leaves.md`](../plans/archived/043-dsh-r4-core-leaves.md) |
