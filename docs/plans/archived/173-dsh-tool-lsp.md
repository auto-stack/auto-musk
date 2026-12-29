# PLAN-173: `@deepseek-ai/dsh-tool-lsp` (Complete Package 2/2)

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-lsp` (`packages/lsp/tool-lsp`, **2/2 complete package**, 438L)
- **Review**: [173-dsh-tool-lsp.md](../../reviews/173-dsh-tool-lsp.md) (`PASS`, 0 blocking)
- **Report**: [173-dsh-tool-lsp.md](../../reports/173-dsh-tool-lsp.md)

## Scope
Port both source files 1:1 to pure Auto:
1. `packages/lsp/tool-lsp/src/render.ts` (`59fd8b273b62df610015c3a0aadd1a79402bb396`, 193L) -> `src/render.at`
2. `packages/lsp/tool-lsp/src/index.ts` (`3a3314a44e97ff08bcecce405d6020c4f11c2048`, 245L) -> `src/index.at`

## Verification Results
- `python -B tools/dsh/verify.py check-source 173 --repo D:/github/deepseek-harness` -> `PASS` (`manifests=397 vendor=9 symbols=14`)
- `python -B tools/dsh/verify.py compare 173 --repo D:/github/deepseek-harness` (post-fix `9eb08b8`) -> `PASS` (`vitest=51/51`, `auto_cases=3`, `traces=6`, `bin_sha256=28d400daca14497c`)
- `python -B -m unittest tests.test_dsh_173_tool_lsp -v` -> `test_01`/`02`/`04` `OK` (pre-fix `6113107`), `test_01` + `test_03` `2/2 OK` (`1378.228s`, 5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`9622743c-e61d-4e02-83d2-5d57ebd50bb2`) -> Round 1 `BLOCK` (1 blocking sync throw in `execute`/`after_ws`) -> Round 2 `VERDICT: PASS` (`9eb08b8`, 0 blocking)
