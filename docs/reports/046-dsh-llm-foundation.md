# PLAN-046 交付报告 · `@deepseek-ai/dsh-llm` 底座叶子与校验策略（第 1/3 片）

- 状态：已完成（独立复审 Round 2 `PASS`，`blocking_findings: 0`）
- 计划：[PLAN-046](../plans/archived/046-dsh-llm-foundation.md)
- 复审：[046 复审报告](../reviews/046-dsh-llm-foundation.md)
- 冻结上游：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- 实现提交：`bf17325e086809d37f54f2d2acff0ee95f843950` + `4f86da46c4908a49ea1637781d1d2b2bad05532d`

## 交付清单

- 新增 `packages/util/error/pac.at`（`name: "dsh_error"`；未改动 `packages/util/error/src/index.at`，`compare 002` 保持 `2/2` 全绿）。
- 增量导出 `vendor/cosmokit/src/index.at`: `pub use misc.accessor_call_count`（并登记于 `upstream/maps/vendor/cosmokit/src/index.toml` `[auto_only_helpers].misc`）。
- 交付 `@deepseek-ai/dsh-llm` 前 8/13 份源文件纯 Auto 实现（`packages/llm/llm/pac.at` + `src/{types,brand,api_key,attribution,call_config,error,adapter_failure,retry_policy}.at`）：
  - `brand.at`：5 项品牌 ID（`MessageId`、`ToolCallId`、`ProviderRequestId`、`LlmAttemptId`、`ReasoningEffortId`）。
  - `api_key.at`：ECMAScript 空白裁剪与可打印 ASCII `0x21..0x7E` 校验。
  - `attribution.at`：RFC 9110 `product` token 校验、小写 `'user-agent'`、`AppIdentityProxyHandler` 动态 `suffix` 读取。
  - `call_config.at`：`callConfigEquals`（含 `stop` 逐元素比对）与不改冻结对象的 WeakSet 等价身份标记。
  - `error.at`：53 项 `LLM_FAILURE_CODES`、8 项 `RETRY_CODE_CHOICES`、6 项错误码常量、`isContextWindowExceededError` / `isQuotaExceededError`、`errorChain`（环/菱形/`AggregateError`/恶意转换）、`isHarnessError` 与独立 `js_base_error_proto()`。
  - `adapter_failure.at`：仅读自有数据描述符（跳过 getter）、快照字段校验、`Error.message` accessor 抛出回退、`HarnessError` 错误码信任边界。
  - `retry_policy.at`：`RetryPolicySchema`（含 `Number.MIN_VALUE` 与 `toJSON()` ref-table 往返）与 `resolveRetryPolicy`（`normal`/`always`/分层冗余字段忽略/分离副本/`Number.MAX_SAFE_INTEGER` 无截断/全部 16 项非法输入报错）。
  - `types.at`：对齐 43 项导出类型（含 `ToolAdditionBlock` / `ToolRemovalBlock` `pub tool_name Str`）。
- 锁、映射与测试：`upstream/dsh.lock`（`[leaves."046"]` + 7 `scc_peer_sources` + 5 `scc_deferred_sources`）、8 份 TOML 映射、`tools/dsh/probes/llm-foundation{,-types}.ts`、`packages/llm/llm/tests/llm_foundation.spec.at`（4 用例 × 2 步 = 8 轨迹）、`tools/dsh/verify.py` `PLAN_SPECS["046"]`、`tests/test_dsh_046_llm_foundation.py`。

## 验证摘要

- `check-source 046`：`PASS`（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=85`）
- `compare 046`：`PASS`（`vitest=50/50 pending=0 type_probe=0 auto_cases=4 traces=8 first_diff=null proof.engine="a2r" legacy_dispatches=0 bin_sha256=7ecdf5189a388075`）
- `unittest tests/test_dsh_046_llm_foundation.py`：`3/3 OK`（`942.414s`，含 2 项源锁/桶越权负控 + 4 项语义变异负控）
- 跨期回归：
  - `compare 002`: `PASS`（`2/2`, `5` cases, `16` traces）
  - `check-source 010` / `compare 010`: `PASS`（`symbols=41`, `4/4` cases, `4` traces）
  - `compare 022`: `PASS`（`17/17`, `4` cases, `7` traces）
  - `compare 034`: `PASS`（`18/18`, `4` cases, `8` traces）
  - `compare 036`: `PASS`（`102/102`, `4` cases, `8` traces）
  - `compare 043`: `PASS`（`60/60`, `4` cases, `8` traces）
  - `compare 045`: `PASS`（`31/31`, `4` cases, `8` traces）
  - `unittest tests/test_dsh_011_verify_contract.py`: `4/4 OK`（`207.162s`）
- 纯 Auto 与工作树守卫：0 `.rs`、0 `use.rs`、0 `extern "C"`、`verify.py` 0 CRLF、`wt-guard.ps1` `clean`。

## 后续交接

- `PLAN-047`：`packages/llm/llm/src/{content,message,assembler,assistant-stream}.ts`（4/13 文件）。
- `PLAN-048`：`packages/llm/llm/src/index.ts`（1/13 文件，`dsh-llm` 桶收口并纳入 `api-key.spec.ts`、`service.spec.ts`、`topology.spec.ts` 等）。
