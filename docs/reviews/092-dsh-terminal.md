# PLAN-092 独立复审报告 — `@deepseek-ai/dsh-terminal`

- 复审结论: `VERDICT: PASS`
- `blocking_findings: 0`
- `non_blocking_findings: 4`
- 分支/提交: `plan-092-dev` @ `a4aeaba8965a2531019f976a53460f2c80d164d5` (base `main` @ `5c2a9f60afd859405e63f44e91a68dbb968d4b48`)
- 固定上游: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- Worktree 卫生: `wt-guard: clean`、`CRLF=0`、零 `__pycache__`、零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`

## 校验摘要

1. 语义一致: `error.at`（15 项 `TerminalErrorCode`、`make_terminal_error`、`make_terminal_backend_cleanup_error` 与 `AggregateError`）、`types.at`（5 个允许信号与 `terminal_session_id_value`）、`index.at`（`TerminalSessionService` 完整生命周期：`registerBackend`/`listBackends`/`spawn` 并发预约与取消优先及未发布回滚/`hasOwnerActivity`/`startSend` 互斥锁/`read`/`signal`/`kill` 幂等合并/`list`/`disposeOwned`/`disposeAll` 的 `finally` 清理/`closeRecords` 的 `Promise.allSettled` 与 `same_ref(closing)` 条件复位）均与固定提交一致。
2. 验证收据: `check-source 092` PASS；`compare-receipt.json` 显示 `vitest=24/24`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=c5eddb8f4d10330d1f81242e90ef008c8f6a74074fe1e6d9f5384ca7e66f18db`；`test_dsh_092_terminal.py` `3/3 OK`（2 负例 + 5/5 语义变异被杀）；`test_dsh_011_verify_contract.py` `4/4 OK`；跨计划回归 `compare 089` PASS（`vitest=15/15`）。
3. 非阻塞项（4）:
   - `src/index.at:621,474,939` 调用 `session.close(...)` 未包 `try/catch`（仅处理 Promise rejection，未捕获同步 throw）。
   - `src/index.at:668,1183` 中 `cleanupFailure` 以 `TAG_UNDEFINED` 作为缺失哨兵而非 `{ error }` 装箱。
   - `src/index.at:1126-1127` `spawn_ok` 中 `tm_snapshot` 先于 `tm_spawn_release` 调用且未包 `try/catch`。
   - `src/error.at:59` `options.has_own("cause")` 仅转发自有属性 `cause`。
