# PLAN-059 独立复审报告 · `@deepseek-ai/dsh-agent-loop` 常量、流帧封装、运行时上下文/系统提示投影与收件箱（第 1/2 片）

- **复审结论**：**`PASS`**（第 2 轮独立复审；第 1 轮发现 2 项阻塞问题，已在 `3207346` 修复并通过复验）
- **blocking_findings**：`0`（R1: `2` → R2: `0`）
- **non_blocking_findings**：R1 `3` + R2 `1`（共 `4` 项，均为低影响非阻塞记录）
- **被审提交**：基线 `deda351` + R2 修复 `3207346`（分支 `plan-059-dev`，worktree `D:/autostack/.wt/musk-059/auto-musk`，基于 `main` @ `1e70b22`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：
  - R1：`PLAN-059 Independent Reviewer`（`a7f389b2-f9c3-4fc6-8f9b-7b0f24dcae24`，只读，`VERDICT: FAIL`，`blocking_findings: 2`）
  - R2：`PLAN-059 Independent Reviewer R2`（`24fad782-142e-4d2a-865d-b279273cc160`，只读，`VERDICT: PASS`，`blocking_findings: 0`）

## R1 阻塞问题与 R2 修复核验

1. **`packages/core/agent-loop/src/inbox.at:99-108` & `333-340`**：`ib_safe_int_val` 原先返回 `i32`（将 `TAG_FLOAT` 安全整数如 `4294967296.0` 截断为 `0`），可能绕过持久化 `agent/inbox/spliced` 越界检查。
   - **修复（`3207346`）**：`ib_safe_int_val` 改为返回 `i64`（`TAG_INT` → `.to(i64)`、`TAG_FLOAT` → `.to(i64)`、含 `TAG_NEG_ZERO` 在内其余返回 `0i64`）；`ib_def_apply` 将 `ilen`、`start`、`removedCount` 均提升至 `i64` 后检查再收窄为 `int`。
2. **`packages/core/agent-loop/src/inbox.at:335`**：`start + removed_count > ilen` 原先在 `i32` 上相加（如 `start = 1, removedCount = 2147483647` 会溢出）。
   - **修复（`3207346`）**：在 `i64` 空间改为 `removed_i64 > ilen_i64 - start_i64`，杜绝溢出与截断，并与上游 `packages/core/agent-loop/src/inbox.ts:35-38` 精确对齐。
- **新增回归断言**：双端探针 `agent-loop-core.ts` 与 `agent_loop_core.spec.at` 均新增 `start: 4294967296`（`badLargeStartMsg` / `badLargeStartCause`）与 `start: 1, removedCount: 2147483647`（`badAddOverflowMsg` / `badAddOverflowCause`），双端 `TRACE|` 逐字段全同。

## 已核验通过项

- **上游指纹与延迟集合**：全部 10 个 blob SHA 与固定 RC5 精确一致；`scc_deferred_sources = ["packages/core/agent-loop/src/agent.ts", "packages/core/agent-loop/src/index.ts"]`。
- **语义对齐**：
  - `constants.at`：`DEFAULT_MAX_PARALLEL_TOOL_CALLS = 10`。
  - `assistant_stream.at`：只读 `attemptId`/`turn`/`step`、实时只读 getter（`ended`, `stream`, `usage`, `finish`, `replayState`）、`settle` 异常时 `abandon()` 后原样重抛、`as_i64_to_js` `i64` 范围保护避免 `JsDate.now().ms` 溢出。
  - `runtime_context.at`：`SystemPromptProjection`（兼容 `surface.nodes` / `_getNodes()`、多块/非文本节点返回 `undefined` 而非 `""`、重基线/清空/追加策略）与 `RuntimeContextProjection`（3 态 `retainedKind`、跨会话隔离、replacement surface 失效、UTF-16 码元原大小写转义 `/<\/system-reminder\s*>/gi`、`CLEARED`）。
  - `inbox.at`：`ReactLoopInbox`（实时 getter `nextTurn`/`nextStep`/`hasPending`、`clear` 先 `next-step` 后 `next-turn`、`claim`、`append`/`prepend`/`replace`/`remove`/`splice` 坐标归一化与事件顺序）与 `inboxProjectionDefinition`（`i64` 无溢出边界检查、跨列表重复 ID 校验、异常 `cause` 包装）。
- **纯净度与约定**：零 `.rs`、零 `use.rs`、零 `extern "C"`、零 CRLF、零调试打印、`src/*.at` 全部跨包 `use` 仅经 `<pkg>.index.*`、全部 `JsCallable` 均为 2 字段、精确 `TAG_*` 常量。
- **已核验收据（只读）**：
  - `cmp059_r2`（`3207346` 源码哈希逐位匹配）：`exits` 全 `0`、`vitest=28/28`（`pending=0`）、`type_probe=0`、`auto_cases=4 == ts_cases=4`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`binary_sha256=5b2fe5a4ad0e22fbfd0e3cfd3cdf2877a6110216f948756965f31a0188536271`。
  - `tests/test_dsh_059_agent_loop_core.py`：`3/3 OK`（`754.499s`，含 2 负控 + 4 语义变异全杀）。
  - R1 基线回归收据（`deda351`）：`058`（`208/208`）、`056`（`28/28`）、`053`（`81/81`）、`052`（`475/475`）、`048`（`139/139`）、`027`（`skip(probe)`）、`test_dsh_011_verify_contract.py`（`4/4 OK`）全绿。

## 非阻塞观察（`non_blocking_findings`）

1. `upstream/maps/packages/core/agent-loop/src/{constants,assistant-stream,runtime-context}.toml` 均将 `test_path` 与 `[[tests]].upstream` 绑定至主测试 `inbox.spec.ts`（符合 `verify.py:3731` 校验规则；`runtime-context.spec.ts` 与 `system-prompt-projection.spec.ts` 通过 `extra_upstream_specs` 全量执行）。
2. `packages/core/agent-loop/src/assistant_stream.at:152-157`：`index` 在 `as_next_rev` 之前递增（上游 `assistant-stream.ts:62-63` 先调 `nextRevision()`）；仅在 `nextRevision` 抛错且随后调用 `abandon()`/`settle()` 时可见。
3. `packages/core/agent-loop/src/inbox.at:235-267`：`ib_check_no_dup_ids` 使用 `List<Str>` 线性查重（$O(N^2)$）。
4. `packages/core/agent-loop/src/inbox.at:325-327`：仅检查 `rc_v.tag() == TAG_UNDEFINED`，而上游 `inbox.ts:35` 使用 `splice.removedCount ?? 0`（对非类型化持久化数据中的 `null` 也回退为 `0`）。
