# PLAN-187 Independent Review: `@deepseek-ai/dsh-terminal-bash` Slice 1/2

- **Plan**: [187-dsh-terminal-bash-core.md](../plans/archived/187-dsh-terminal-bash-core.md)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewed Commit**: `e6c7de6`
- **Final Verdict**: **`PASS`** (0 blocking)

## Verification Summary

- Exact upstream blobs match: `config.ts` (`7cb37f1b`), `sanitize.ts` (`1f28315f`), `config.spec.ts` (`873a4841`), `package.json` (`d4c19bd4`).
- `config.at` and `sanitize.at` match upstream behavior across defaults, `resolveConfig`, all 7 `validateConfig` errors & bound checks, `PROMPT_MARKER_PREFIX`, `CONTROLLED_PROMPT`, `utf8_byte_length`, `normalizeTerminalText`, and `TerminalSanitizer` (`push`/`flush`, split OSC/CSI/ST/BEL, `promptTail`, `trailingCR`, pending overflow & `discardPrefix`).
- `[leaves."187"]` (`scc_deferred_sources` = `session.ts`, `index.ts`) and `PLAN_SPECS["187"]` sit strictly before `"201"`, with `win32` Vitest skip matching `windowsUnsupportedPackages` in `vitest.config.ts` @ `9c2670d3` (`16` off-`win32`).
- Purity verified: 0 `.rs` files in `packages/terminal/terminal-bash/`, LF-only, 0 forbidden tokens, 0 Desktop-owned files touched.
- Evidence: `check-source 187` PASS (`manifests=397 vendor=9 symbols=13`), `compare 187` PASS (`vitest=skip(probe)`, `auto_cases=3`, `traces=6`, `bin_sha256=537886c1682257ab`), `tests.test_dsh_187_terminal_bash_core` `4/4 OK` (`1418.428s`, 5/5 mutations killed by `"TS vs Auto divergence"`).

## Non-Blocking Notes

1. `config.at:24` — unused `TAG_UNDEF`; `sanitize.at:14-16` — unused `TAG_BOOL`, `TAG_INT`, `TAG_STR`.
2. `sanitize.toml:6-7` — `test_path` points to `tests/config.spec.ts` (`sanitize.spec.ts` is included in `verify.py` `extra_upstream_specs` off-`win32`).
3. Probe uses explicit `shellPath: '/usr/bin/pwsh'`; default `pwsh` fallback is disclosed in `config.toml` `[gaps]`.
4. Probe does not separately exercise `discardOscEscape` non-`\` false-ST recovery or `trailingCR` + `\nb` across chunks.
