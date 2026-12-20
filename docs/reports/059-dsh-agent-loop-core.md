# PLAN-059 交付报告 · `@deepseek-ai/dsh-agent-loop` 常量、流帧封装、运行时上下文/系统提示投影与收件箱（第 1/2 片）

- **状态**：已通过独立复审 R2（`VERDICT: PASS`，`blocking_findings: 0`，R1 发现的 2 项阻塞问题已在 `3207346` 修复）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **分支 / 提交**：`plan-059-dev`（基线 `deda351` + 修复 `3207346`，基于 `main` @ `1e70b22`）
- **关联文档**：[归档计划](../plans/archived/059-dsh-agent-loop-core.md) · [独立复审](../reviews/059-dsh-agent-loop-core.md) · [constants 映射](../../upstream/maps/packages/core/agent-loop/src/constants.toml) · [assistant-stream 映射](../../upstream/maps/packages/core/agent-loop/src/assistant-stream.toml) · [runtime-context 映射](../../upstream/maps/packages/core/agent-loop/src/runtime-context.toml) · [inbox 映射](../../upstream/maps/packages/core/agent-loop/src/inbox.toml)

## 交付清单

- `packages/core/agent-loop/pac.at`（依赖 `cosmokit`、`cordis`、`util_values`、`dsh_llm`、`dsh_session`、`dsh_session_projection`、`dsh_agent`）。
- `packages/core/agent-loop/src/{constants,assistant_stream,runtime_context,inbox}.at`（纯 Auto，0 CRLF，4/6 源文件；`agent.ts`、`index.ts` 推迟至 `PLAN-060`）。
- `packages/core/agent-loop/tests/agent_loop_core.spec.at`、`tools/dsh/probes/agent-loop-core{,-types}.ts`、`upstream/dsh.lock` `[leaves."059"]`、`upstream/maps/packages/core/agent-loop/src/*.toml`（4 份）、`tools/dsh/verify.py` `PLAN_SPECS["059"]`、`tests/test_dsh_059_agent_loop_core.py`。

## 验证结果（worktree `3207346` / `deda351`）

| 检查项 | 结果 | 关键证据 |
|---|---|---|
| `check-source 059` | PASS | `commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=8`, `scc_deferred_sources=["packages/core/agent-loop/src/agent.ts", "packages/core/agent-loop/src/index.ts"]` |
| `compare 059`（R2 `3207346`） | PASS | `vitest=28/28`（`inbox=7`, `runtime-context=12`, `system-prompt-projection=9`）, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=5b2fe5a4ad0e22fb` |
| `tests/test_dsh_059_agent_loop_core.py`（R2） | PASS | `Ran 3 tests in 754.499s — OK`（2 负控 + 4 语义变异全杀） |
| `tests/test_dsh_011_verify_contract.py`（R1） | PASS | `Ran 4 tests in 136.007s — OK` |
| `compare 058`（跨期回归，R1） | PASS | `vitest=208/208`, `auto_cases=4`, `traces=8`, `bin_sha256=77ddfd095e6f7272` |
| `compare 056`（跨期回归，R1） | PASS | `vitest=28/28`, `auto_cases=4`, `traces=8`, `bin_sha256=beb27bd2127c7ffd` |
| `compare 053`（跨期回归，R1） | PASS | `vitest=81/81`, `auto_cases=4`, `traces=8`, `bin_sha256=8440c4168d4e22aa` |
| `compare 052`（跨期回归，R1） | PASS | `vitest=475/475`, `auto_cases=4`, `traces=8`, `bin_sha256=944f51a9c169bb16` |
| `compare 048`（跨期回归，R1） | PASS | `vitest=139/139`, `auto_cases=4`, `traces=8`, `bin_sha256=4dfdd1bceae4514e` |
| `compare 027`（跨期回归，R1） | PASS | `vitest=skip(probe)`, `auto_cases=4`, `traces=8`, `bin_sha256=1fdfb0dfe500a6b4` |
| 纯净度 / LF / `wt-guard.ps1` | PASS | 0 `.rs`、0 `use.rs`、0 `extern "C"`、`AsCb`/`RcCb`/`IbCb`/`SpecCb` 均 2 字段、精确 `TAG_*` 常量、0 CRLF、`wt-guard: clean` |
