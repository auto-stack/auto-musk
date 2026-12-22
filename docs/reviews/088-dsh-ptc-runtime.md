# PLAN-088 独立复审报告 — `@deepseek-ai/dsh-ptc-runtime`

- 复审结论: `VERDICT: PASS`
- `blocking_findings: 0`
- `non_blocking_findings: 3`
- 分支/提交: `plan-088-dev` @ `789168be7e8462bd8cfb5503b4ee486d958be939` (base `main` @ `4a12d21cd8d7be923d4b2b0729e5fd1a5f548342`)
- 固定上游: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- Worktree 卫生: `wt-guard: clean`、`CRLF=0`、零 `__pycache__`、零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`

## 校验摘要

1. 语义一致: `types.at` 导出 `PTC_PROGRAM_FORMAT_FUNCTION_BODY = "function-body"`；`RESERVED_BINDING_GLOBALS` (5/5)、`RESERVED_ERROR_MEMBERS` (6/6)、`DUNDER_MEMBER` (UTF-16 行终止符过滤 + `n <= 4` 拒绝)、`PORTABLE_RESERVED_WORDS` (71/71) 与固定上游逐项一致。
2. 服务契约: `PtcRuntime` 使用 `Service.define_subclass("PtcRuntime", Service.ctor_js(), cb)` 保留原生 `prototype`，服务名 `"ptcRuntime"`，只读 getter `programFormat`/`retainsState`/`executionInstructions`/`sandboxMode`/`timeout` 与 `release` (`kind=0`) 完整对齐，`root_id: 0` 无 `_root_id` 访问，支持 `_this` 透传。
3. 验证收据: `compare-receipt.json` 显示 `vitest=9/9`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=29011ed61cf5e54745d7ac60186dbc9e8631972c9bc467616ffb18a5f521cd1a`；`test_dsh_088_ptc_runtime.py` `3/3 OK`（2 负例 + 5/5 语义变异被杀）；`test_dsh_011_verify_contract.py` `4/4 OK`。
4. 非阻塞项（3）:
   - `packages/ptc-runtime/ptc-runtime/src/index.at:24` 保留了未使用的 `_ptc_proto_box` 变量。
   - `upstream/maps/packages/ptc-runtime/ptc-runtime/src/index.toml:53-67` 中 `[[tests]]` 映射受 `verify.py` 仅校验 `upstream_spec_rel` 限制，3 条指向 `service.spec.ts` 条目而非 `reserved.spec.ts`。
   - 双端探针断言 `release()` fulfilled（`promise_state == 1`），未重复断言返回值 `undefined`（Vitest 已覆盖）。
