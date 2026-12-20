# PLAN-061 交付报告 · `@deepseek-ai/dsh-llm-retry` 提供商路由的模型请求重试策略（整包闭合 3/3）

- **状态**：已通过独立复审 R2（`VERDICT: PASS`，`blocking_findings: 0`，R1 发现的 1 项阻塞问题已在 `dcae241` 修复）
- **包闭合**：`@deepseek-ai/dsh-llm-retry` **`3/3`** 源文件闭合（`scc_deferred_sources = []`），覆盖上游 5 份 Vitest 规格共 **`46/46`** 通过（`0` 失败，`0` 跳过）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **分支 / 提交**：`plan-061-dev`（基线 `6b27203` + R2 修复 `dcae241`，基于 `main` @ `5c8cfa3`）
- **关联文档**：[归档计划](../plans/archived/061-dsh-llm-retry.md) · [独立复审](../reviews/061-dsh-llm-retry.md) · [brand 映射](../../upstream/maps/packages/llm/llm-retry/src/brand.toml) · [types 映射](../../upstream/maps/packages/llm/llm-retry/src/types.toml) · [index 映射](../../upstream/maps/packages/llm/llm-retry/src/index.toml)

## 交付清单

- `packages/llm/llm-retry/pac.at`（依赖 `cosmokit`, `schemastery`, `cordis`, `dsh_brand`, `dsh_timeout`, `util_crypto`, `dsh_llm`, `dsh_session`, `dsh_session_projection`, `dsh_agent`）。
- `packages/llm/llm-retry/src/{brand,types,index}.at`（纯 Auto，0 CRLF，闭合 `3/3` 源文件，`scc_deferred_sources = []`）。
- `packages/llm/llm-retry/tests/llm_retry.spec.at`、`tools/dsh/probes/llm-retry{,-types}.ts`、`upstream/dsh.lock` `[leaves."061"]`、`upstream/maps/packages/llm/llm-retry/src/{brand,types,index}.toml`、`tools/dsh/verify.py`（`PLAN_SPECS["061"]`，精确固定 `46/0/46`）、`tests/test_dsh_061_llm_retry.py`。

## 验证结果（worktree `dcae241` / `6b27203`）

| 检查项 | 结果 | 关键证据 |
|---|---|---|
| `check-source 061`（`dcae241`） | PASS | `commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=7`, `scc_deferred_sources=[]` |
| `compare 061`（r7，`dcae241`） | PASS | `vitest=46/46`（`initialization` 4 / `loader-composition` 1 / `persistence` 1 / `retry` 32 / `transport-recovery` 8，0 pending）, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=804e61721b031ca1`, 运行时 `ts_resolved_imports` 命中 `brand.ts`、`index.ts` |
| `tests/test_dsh_061_llm_retry.py`（`dcae241`） | PASS | `Ran 3 tests in 1155.916s — OK`（含 2 项负控 + 4 项语义变异全杀） |
| `tests/test_dsh_011_verify_contract.py`（基线 `6b27203`） | PASS | `Ran 4 tests in 202.361s — OK` |
| `compare 060`（跨期回归，基线 `6b27203`） | PASS | `vitest=479/479`, `auto_cases=4`, `traces=8`, `bin_sha256=f16681d9fab3429a` |
| `compare 059`（跨期回归，基线 `6b27203`） | PASS | `vitest=28/28`, `auto_cases=4`, `traces=8`, `bin_sha256=5f90b0eeb44a90c5` |
| `compare 056`（跨期回归，基线 `6b27203`） | PASS | `vitest=28/28`, `auto_cases=4`, `traces=8`, `bin_sha256=26604c2e991827f3` |
| `compare 053`（跨期回归，基线 `6b27203`） | PASS | `vitest=81/81`, `auto_cases=4`, `traces=8`, `bin_sha256=40adce262b45d837` |
| `compare 052`（跨期回归，基线 `6b27203`） | PASS | `vitest=475/475`, `auto_cases=4`, `traces=8`, `bin_sha256=f225fea2acf1ceb1` |
| `compare 048`（跨期回归，基线 `6b27203`） | PASS | `vitest=139/139`, `auto_cases=4`, `traces=8`, `bin_sha256=1b5549008afd65a9` |
| `compare 036`（跨期回归，基线 `6b27203`） | PASS | `vitest=102/102`, `auto_cases=4`, `traces=8`, `bin_sha256=e62effe9b2ce4fe0` |
| `compare 027`（跨期回归，基线 `6b27203`） | PASS | `vitest=skip(probe)`, `auto_cases=4`, `traces=8`, `bin_sha256=47689a475c42756e` |
| 纯净度 / LF / `wt-guard.ps1` | PASS | 0 `.rs`、0 `use.rs`、0 `extern "C"`、全部跨包 `use` 经 `<pkg>.index.*`、全部 `JsCallable` 2 字段、精确 `TAG_*` 常量、0 CRLF、`wt-guard: clean` |

## 关键修复与经验记录

- `upstream/dsh.lock`：为 `index.ts` 的重导出（`./brand.ts`、`./types.ts`）补齐重复条目，对齐 `verify.py` AST 扫描结果。
- `tools/dsh/probes/llm-retry{,-types}.ts` 与 `llm_retry.spec.at`：移除 `LlmFailure` 上不存在的 `retryable` 字段；将 `resolveBackoff` 的 `initialDelayMs` 从 `0` 改为 `1`（上游要求正有限数）。
- `packages/llm/llm-retry/src/index.at`：
  - 新增 `lr_str_gt` 替代不支持的 `Str > Str` 比较，补齐 `.slice(...).to(Str)`、移除 void `arr_splice_remove_one` 绑定及补齐 `sigs.push(...move)`。
  - `save_proj_handle` 返回 `JsVal.of_undefined()`（对齐 `Promise<void>`），修复 Cordis `runner_safe_collect` 将 `projHandle` 视为 `Invalid effect` 而提前触发 `eff_cleanup` 卸载监听的问题。
  - R1 复审后（`dcae241`）：将 `apply()` 同步配置校验与注册包裹进 `try/catch` 并返回 `promise_reject(setup_err)`（`[B1]`），`on_request_error` 严格判断 `TAG_UNDEFINED` 并包裹同步 `next()` 抛错（`[N1]`），`always` 分支同步抛错改为 microtask 派发（`[N2]`），并在 `llm_retry.spec.at` 用 `await_err_msg_async` 严格验证 Promise 拒绝。
