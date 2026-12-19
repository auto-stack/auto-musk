# PLAN-057 交付报告 · `@deepseek-ai/dsh-tools` 错误码、展示类型、事件声明、契约、执行器抽象与 Schema 校验（第 1/2 片）

- **状态**：已通过独立复审（`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 5`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **分支 / 基线提交**：`plan-057-dev` @ `71f74e6`
- **关联文档**：[归档计划](../plans/archived/057-dsh-tools-schema-contracts.md) · [独立复审](../reviews/057-dsh-tools-schema-contracts.md) · [schema 映射](../../upstream/maps/packages/core/tools/src/schema.toml) · [json-schema 映射](../../upstream/maps/packages/core/tools/src/json-schema.toml) · [contracts 映射](../../upstream/maps/packages/core/tools/src/contracts.toml) · [executor 映射](../../upstream/maps/packages/core/tools/src/executor.toml)

## 交付清单

- `packages/core/tools/pac.at`（依赖 `cosmokit`、`schemastery`、`cordis`、`util_values`、`dsh_llm`）。
- `packages/core/tools/src/{error_codes,presentation,events,contracts,executor,json_schema,schema}.at`（纯 Auto，0 CRLF，7/10 源文件；`batch.ts`, `pipeline.ts`, `index.ts` 推迟至 `PLAN-058`）。
- `packages/core/tools/tests/tools_schema.spec.at`、`tools/dsh/probes/tools-schema{,-types}.ts`、`upstream/dsh.lock` `[leaves."057"]`、`upstream/maps/packages/core/tools/src/*.toml`（7 份）、`tools/dsh/verify.py` `PLAN_SPECS["057"]`、`tests/test_dsh_057_tools_schema.py`。

## 验证结果（worktree `71f74e6` 基线）

| 检查项 | 结果 | 关键证据 |
|---|---|---|
| `check-source 057` | PASS | `commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=66`, `scc_deferred_sources=["packages/core/tools/src/batch.ts", "packages/core/tools/src/pipeline.ts", "packages/core/tools/src/index.ts"]` |
| `compare 057` | PASS | `vitest=36/36`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=74127492d6ec2d61`（复审独立重跑 `2761c16ac6c28c81`） |
| `tests/test_dsh_057_tools_schema.py` | PASS | `Ran 3 tests in 1717.580s — OK`（2 负控 + 4 语义变异全过） |
| `compare 056`（跨期回归） | PASS | `vitest=28/28`, `auto_cases=4`, `traces=8`, `bin_sha256=f4d4c1758b73a9be` |
| `compare 055`（跨期回归） | PASS | `vitest=22/22`, `auto_cases=4`, `traces=8`, `bin_sha256=1f3d412d4243abaa` |
| `compare 054`（跨期回归） | PASS | `vitest=18/18`, `auto_cases=4`, `traces=8`, `bin_sha256=78ec4d1500b2e34d` |
| `compare 053`（跨期回归） | PASS | `vitest=81/81`, `auto_cases=4`, `traces=8`, `bin_sha256=051d0a30eb696107` |
| `compare 052`（跨期回归） | PASS | `vitest=475/475`, `auto_cases=4`, `traces=8`, `bin_sha256=f0253f3a06f82903` |
| `compare 049`（跨期回归） | PASS | `vitest=87/87`, `auto_cases=4`, `traces=8`, `bin_sha256=e286d82d6541e2b1` |
| `compare 027`（跨期回归） | PASS | `vitest=skip(probe)`, `auto_cases=4`, `traces=8`, `bin_sha256=469ba294506eae9e` |
| `tests/test_dsh_011_verify_contract.py` | PASS | `Ran 4 tests in 173.968s — OK` |
| 纯净度 / LF / `wt-guard.ps1` | PASS | 0 `.rs`、0 `use.rs`、0 `extern "C"`、`SchemaCb`/`SpecCb` 均 2 字段、精确 `TAG_*` 常量、0 CRLF、`wt-guard: clean` |
