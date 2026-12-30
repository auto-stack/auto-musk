# PLAN-187 Delivery Report: `@deepseek-ai/dsh-terminal-bash` Slice 1/2

- **Plan**: [187-dsh-terminal-bash-core.md](../plans/archived/187-dsh-terminal-bash-core.md)
- **Review**: [187-dsh-terminal-bash-core.md](../reviews/187-dsh-terminal-bash-core.md) (`VERDICT: PASS`)
- **Package**: `@deepseek-ai/dsh-terminal-bash` (Slice 1/2: 2/4 files; `session.ts` + `index.ts` deferred to `PLAN-188`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Commit**: `e6c7de6`

## Summary

Ported `config.ts` and `sanitize.ts` of `@deepseek-ai/dsh-terminal-bash` into pure Auto with zero `.rs` files:
- `src/config.at` (`config.ts` `7cb37f1b`) — `DEFAULT_BASH_SHELL`, `default_bash_args`, `default_pwsh_args`, `config_schema` (16 fields), `resolve_config` (dialect fallback + optional `set_tb_host`), and `validate_config` (all 7 error messages & bound checks).
- `src/sanitize.at` (`sanitize.ts` `1f28315f`) — `PROMPT_MARKER_PREFIX`, `CONTROLLED_PROMPT`, `utf8_byte_length`, `normalize_terminal_text`, and streaming `TerminalSanitizer` (`push`/`flush`, split OSC/CSI/ST/BEL, `promptTail`, `trailingCR`, bounded pending overflow & `discardPrefix`).

## Verification

- `check-source 187`: `PASS` (`manifests=397 vendor=9 symbols=13`).
- `compare 187`: `PASS` (`vitest=skip(probe)` per upstream `windowsUnsupportedPackages`, `auto_cases=3`, `traces=6`, `bin_sha256=537886c1682257ab`).
- `tests.test_dsh_187_terminal_bash_core`: `Ran 4 tests in 1418.428s — OK` (5/5 mutations killed by `"TS vs Auto divergence"`).
- Independent review: **`VERDICT: PASS`** (0 blocking).
