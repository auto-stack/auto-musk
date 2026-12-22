# PLAN-092: `@deepseek-ai/dsh-terminal`

- 状态: 进行中
- 上游包: `@deepseek-ai/dsh-terminal` (`packages/terminal/terminal`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/error.ts`、`src/types.ts`、`src/index.ts` (3/3)
- 测试文件: `tests/service.spec.ts`
- 目标包: `packages/terminal/terminal` (`dsh_terminal`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_error`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`）

## 目标与验收

1. 逐字镜像 `TerminalError`、`TerminalBackendCleanupError`、`TerminalSessionId` 与 `TerminalSessionService` (`ctx.terminals`) 的完整生命周期与并发语义。
2. `check-source 092` 通过，无 `scc_deferred_sources`。
3. `compare 092` 通过：Vitest `24/24`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`。
4. `tests/test_dsh_092_terminal.py` `3/3 OK`（2 个负例 + 5/5 语义变异被杀），`tests/test_dsh_011_verify_contract.py` `4/4 OK`。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
