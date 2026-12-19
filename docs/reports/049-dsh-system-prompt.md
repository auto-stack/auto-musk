# PLAN-049 交付报告 · `@deepseek-ai/dsh-system-prompt` 系统提示词装配、作用域覆盖与工具排序

- **状态**：已通过独立复审（`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 7`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **分支 / 基线提交**：`plan-049-dev` @ `2ce5b89ce206a4a4ebc1c705e2ce8fcf3fda9870`
- **关联文档**：[归档计划](../plans/archived/049-dsh-system-prompt.md) · [独立复审](../reviews/049-dsh-system-prompt.md) · [符号映射](../../upstream/maps/packages/core/system-prompt/src/index.toml)

## 交付清单

- `packages/core/system-prompt/pac.at`（0 CRLF，依赖 `cosmokit`、`schemastery`、`cordis`、`dsh_scope`）。
- `packages/core/system-prompt/src/index.at`（纯 Auto，0 CRLF，2 字段 `PromptCallable`）：镜像 `packages/core/system-prompt/src/index.ts`（blob `66d0e53a39a8f8bf8329c89629db571a8e65cd83`，699 行），闭合 `@deepseek-ai/dsh-system-prompt` 全部 `1/1` 源文件（`scc_deferred_sources = []`）。
- `packages/core/system-prompt/tests/system_prompt.spec.at`（0 CRLF）、`tools/dsh/probes/system-prompt{,-types}.ts`。
- `upstream/dsh.lock` `[leaves."049"]`、`upstream/maps/packages/core/system-prompt/src/index.toml`（含 `[package_imports]`）、`tools/dsh/verify.py` `PLAN_SPECS["049"]`（0 CRLF）。
- `tests/test_dsh_049_system_prompt.py`（2 项源锁/桶越权负控 + 4 项语义变异负控）。

## 验证结果（worktree `2ce5b89` 基线）

| 检查项 | 结果 | 关键证据 |
|---|---|---|
| `check-source 049` | PASS | `commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=20`, `scc_deferred_sources=[]` |
| `compare 049`（基线） | PASS | `vitest=87/87`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=940e8a86be8f7a4a`（复审独立重跑 `bin_sha256=cc080a21d405cadb`） |
| `tests/test_dsh_049_system_prompt.py` | PASS | `Ran 3 tests in 825.597s — OK`（2 负控 + 4 语义变异全过） |
| `compare 043` | PASS | `vitest=60/60`, `auto_cases=4`, `traces=8`, `bin_sha256=f4bd48745224b971` |
| `compare 048` | PASS | `vitest=139/139`, `auto_cases=4`, `traces=8`, `bin_sha256=82e3662e92f25adc` |
| `compare 027` | PASS | `vitest=skip(probe)`, `auto_cases=4`, `traces=8`, `bin_sha256=5e59572b08f28578` |
| `tests/test_dsh_011_verify_contract.py` | PASS | `Ran 4 tests in 210.245s — OK` |
| 纯净度 / LF / `wt-guard.ps1` | PASS | 0 `.rs`、0 `use.rs`、0 `extern "C"`、`PromptCallable` 2 字段、全部跨包 `use` 仅经 `.index.*`、0 CRLF、`wt-guard: clean` |

## `@deepseek-ai/dsh-system-prompt` 全包累计签收（1/1）

- `PLAN-049`（1/1）：`87/87` Vitest（`system-prompt.spec.ts`、`scoped.spec.ts`、`tool-order.spec.ts`），`0` 跳过，`0` `.rs` / FFI。
