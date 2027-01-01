# Independent Review — PLAN-258 (`@deepseek-ai/dsh-typert-loader`)

- **Reviewer**: `PLAN-258 Independent Reviewer` (`b0fd84a3-90c9-4e42-a7c9-2eef10c9cf23`)
- **Commit Reviewed**: `7ef09ef` (follow-up test-only fix switching spec lazy getter probe to `register_getter_const` and mutation #1 to `if false {`)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Verdict**: **`VERDICT: PASS` (0 blockers)**

## Findings Summary
1. **Symbol / Export Parity**: `TYPERT_HOST_EXPORT`, `name` (`PLUGIN_NAME`), `inject` (`inject_services`), `Config` (`Config` + `config_schema`), `validateTypertManifest` (`validate_typert_manifest`), `typertExportOf` (`typert_export_of`), and `apply` match upstream.
2. **Behavioral Parity**: Package ownership, `face === "host"`, `schemas`, `model.{services,events,objects}`, `MEMBER_KINDS`, `requireInvocation`, lazy `requireSchemaProjection` (`has_own` + `prop_is_accessor` without invoking getters), `typertExportOf` (string + conditional `.default`), `apply` (`ctx.baseUrl` guard, `pluginPackages` + host seam fallback, negative cache, two-armed `pending` settle, `internal/plugin` microtask flush, activation `AggregateError`, steady-state `ctx.logger.error`, `ctx.effect` cleanup) all match upstream.
3. **Purity & Scope**: Zero `.rs`, zero forbidden tokens, LF only, no duplicate `use`/`pub use`, strictly scoped to `PLAN-258`.
4. **Mutation Tests**: All 5/5 mutations kill meaningful invariants with strict `TS vs Auto divergence` (`Ran 4 tests in 980.658s — OK`).

## Non-Blocking Observations
- `packages/typert/loader/src/index.at:8`: unused `use cosmokit.misc.js_strict_equal`.
- `packages/typert/loader/src/index.at:972`: unused `var st = tl_gp(data, "st")` inside `tl_effect_setup`.
- `set_typert_loader_host` docstring / `[gaps]` may additionally note optional `parseJson?(raw) -> object` used by `tl_parse_json`.
