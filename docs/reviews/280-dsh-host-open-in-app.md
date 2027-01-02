# Review — PLAN-280 (`@deepseek-ai/dsh-host-open-in-app`)

- **Reviewer**: Independent read-only `research` subagent (`5476ca3e-0483-47ce-b671-0d5b2c419519`)
- **Commit Reviewed**: `45d78b154a0b709a5afd3c0287198d2a36f1dc75`
- **Pinned Upstream**: `9c2670d3bce5275e0d1610272958121af87787bb`
- **Verdict**: **`VERDICT: PASS`** (0 blockers)

## Checks

1. **Purity & Hygiene — PASS**: 19 files strictly scoped to PLAN-280; zero `.rs`, zero `use.rs`/`extern "C"`/`prop_own_value` in sources/probes/specs/maps; LF endings; zero Desktop-owned files touched; `PLAN-034` `packages/util/launch-environment` untouched.
2. **Semantic Parity (6/6 modules) — PASS**: `routes_shared.at`, `internals.at`, `catalog.at` (34/34 entries in exact order), `resolver.at` (all 10 locator kinds, parsers, SSH guard, single-pass registry read, numeric sort, primary+fallback+`ENOENT`→`missing`), `icons.at` (macOS/Windows/Linux strategies), `index.at` (trust fence, 405/415/413/400/404/502/200, icon cache, stale-launcher refresh).
3. **Probes & Auto Spec — PASS**: Zero hardcoded result literals; `CASE_PASS|` and `ALL_SPEC_PASS|3`.
4. **Symbol Maps — PASS**: Exact pinned blob hashes across all 6 `.toml` maps and `dsh.lock`; honest `[gaps]`.
5. **Mutations — PASS**: 5 unique non-crashing mutations (`wrong_apps_path`, `wrong_max_body`, `wrong_plugin_name`, `drop_ssh_guard`, `wrong_content_type`) asserting `TS vs Auto divergence`.

## Non-Blocking Notes

1. `resolver.at` `find_reg_type_token` checks `REG_EXPAND_SZ` across the full line before `REG_SZ` (upstream regex picks leftmost token).
2. `resolver.toml` `[gaps]` can additionally note `_timeout_ms` is not wired to `AbortSignal.timeout`.
3. `icons.at` temp cleanup runs sequentially rather than in a `finally` block.
4. `index.at` `extract_pathname` assumes origin-form `req.url` and ASCII UTF-8 JSON body byte length.
5. `case_2` passes `{}` (no `icon` field) in Auto vs `{ launch: { kind: 'shell-open' } }` in TS for `iconNone`; `case_3` exercises `403`, with `401` sharing the identical branch.
