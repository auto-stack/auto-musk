# PLAN-063 独立复审报告 · `@deepseek-ai/dsh-agent-default-model` 默认模型选择配置服务（整包闭合 1/1）

- **复审结论**：**`PASS`**（第 2 轮独立复审；第 1 轮发现 1 项阻塞问题，已在 `54cd257` 修复并通过复验）
- **blocking_findings**：`0`（R1: `1` → R2: `0`）
- **non_blocking_findings**：R1 `7`（其中 `[N2]`/`[N3]`/`[N6]` 已在 `54cd257` 一并修复）→ R2 `1` 新增测试辅助常量记录 + 4 项既记非阻塞观察
- **被审提交**：基线 `3f6c527` + R2 修复 `54cd257`（分支 `plan-063-dev`，worktree `D:/autostack/.wt/musk-063/auto-musk`，基于 `main` @ `9845634`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：
  - R1：`PLAN-063 Independent Reviewer`（`43e3831c-1eaf-4931-a400-bbd46bc66f58`，只读，`VERDICT: FAIL`，`blocking_findings: 1`，`non_blocking_findings: 7`）
  - R2：`PLAN-063 Independent Reviewer R2`（`4f4f2d85-f082-4861-91e6-1ffb8d927ec6`，只读，`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 1`）

## R1 阻塞问题与 R2 修复核验

1. **`packages/core/agent-default-model/src/index.at:90` (`[B1]`)**：`adm_get_state(self_obj)` 使用 `self_obj.prop_own_value(JsKey.sym(adm_state_sym()))`，绕过了 Cordis 的 `PROXY_TRACEABLE` / `PROXY_WITH_PROPS` 代理壳；当通过 `ctx.agentDefaultModel` / `ctx.get('agentDefaultModel')` 调用时，状态槽返回 `undefined`，导致 `currentSelection()` 失真且 `saveSelection()` 静默空操作。
   - **修复（`54cd257`）**：在 `adm_get_state` 中先守卫 `TAG_UNDEFINED`/`TAG_NULL`，改用 `proxy_get(self_obj.share(), JsKey.sym(adm_state_sym()), self_obj)`（`vendor/cordis/src/utils.at:1126-1134,1152-1154` 对 symbol 键自动穿透双层代理）；并在 `tools/dsh/probes/agent-default-model.ts` 与 `packages/core/agent-default-model/tests/agent_default_model.spec.at` 的 `case_3` 中增加经 `ctx.get('agentDefaultModel')` 调用 `currentSelection()` 与 `saveSelection(...)` 的双端覆盖。
- **一并修复的 R1 非阻塞项**：
  - `adm_dispatch("ctor")`（`[N2]`）：改从 `ctx.reflect._root_id`（`adm_gp`）读取 `root_id`，取代 `fib_js.prop_own_value("root_id")`。
  - 常量命名（`[N3]`）：补充 `const TAG_NULL int = 1`，替换 `adm_gp` 中的字面量 `1`。
  - `adm_save_selection`（`[N6]`）：将 `entry`、`editor` 与 `next.*` 属性读取包入 `try/catch`，同步抛错时返回 `promise_reject(prep_err)`（不污染 `st.saves`），提前返回时返回 `promise_resolve(undefined)`，严格对齐上游 `async saveSelection(...)`。

## 已核验通过项

- **上游指纹与延迟集合**：`package.json`（`cbb98e0c…`）、`src/index.ts`（`bfaffed6…`）、`tests/agent-default-model.spec.ts`（`026f9748…`）均与冻结 RC5 精确一致；`scc_deferred_sources = []`（闭合 `1/1`）。
- **语义对齐**：`Config` schema（`provider`/`model` required+volatile，`reasoningEffort` optional+volatile）、`settings.configure({ auto: false }, ownerContext.fiber)` 清理回调返还、`currentSelection()` 省略 `reasoningEffort` 键/`reasoning_effort_id` 品牌化/独立拷贝返回、`saveSelection(next)` 入队前同步快照、串行承诺链、拒绝隔离与同步抛错转 rejected Promise 均与上游逐行对齐。
- **纯净度与约定**：零 `.rs`、零 `use.rs`、零 `extern "C"`、零 CRLF；全部跨包 `use` 均严格走 `<pkg>.index.*`；`AdmCallable` 为 2 字段；精确 `TAG_*` 常量对齐 `vendor/cosmokit/src/misc.at:5-19`。
- **已核验收据**：
  - `check-source 063`（`54cd257`）：PASS（`manifests=397`, `vendor=9`, `symbols=2`）。
  - `compare 063`（r4，`54cd257`）：PASS（`vitest=3/3`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=None`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=68ddf5bb90c45a23`, `ts_resolved_imports`: `packages/core/agent-default-model/src/index.ts`）。
  - `tests/test_dsh_063_agent_default_model.py`（`54cd257`）：`Ran 3 tests in 613.724s — OK`（2 项负控 + 4 项语义变异全杀）。
  - `tests/test_dsh_011_verify_contract.py`（基线 `3f6c527`）：`Ran 4 tests in 150.665s — OK`。
  - 跨期回归（基线 `3f6c527`）：`062`（147/147）、`061`（46/46）、`060`（479/479）、`056`（28/28）、`048`（139/139）、`038`（140/140）、`039`（117/117）全绿。

## 非阻塞观察

1. `[R2-N1]` `packages/core/agent-default-model/tests/agent_default_model.spec.at:35`：测试辅助函数 `gp` 中仍使用 `t == 1` 而非命名 `const TAG_NULL int = 1`。
2. 既记 R1 非阻塞项：`adm_as_str_val` 对非字符串回退 `""`（`[N1]`）；`adm_read_volatile` 对非 volatile 值原样返回（`[N4]`）；`_adm_states` 未在 fiber dispose 时回收（`[N5]`）；双端探针使用 mock volatile 对象（`[N7]`，上游 Vitest 已覆盖真实 `liveConfig`/`configurationFixture`）。
