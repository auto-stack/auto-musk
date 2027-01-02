# PLAN-280: `@deepseek-ai/dsh-host-open-in-app` (6/6 closure)

- **Status**: `completed` (merged via `--ff-only` to `main`)
- **Upstream**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-host-open-in-app` (`packages/host/open-in-app`)
- **Worktree / Branch**: `D:/autostack/.wt/musk-280/auto-musk` (`plan-280-dev`)
- **Implementation Commit**: `45d78b1`
- **Dependencies**: `022` (`schemastery`), `027` (`cordis`), `034` (`launch_environment`), `037` (`dsh-native-command`), `082` (`dsh-subprocess`), `122` (`dsh-host-webserver`)

## Scope (6/6 Modules)

- `packages/host/open-in-app/src/routes_shared.at` ← `src/shared.ts` (renamed because `shared` is an Auto reserved keyword)
- `packages/host/open-in-app/src/internals.at` ← `src/internals.ts`
- `packages/host/open-in-app/src/catalog.at` ← `src/catalog.ts` (all 34 entries in exact menu order)
- `packages/host/open-in-app/src/resolver.at` ← `src/resolver.ts` (all 10 locator kinds, registry dump/desktop/exec/expand parsers, single-pass registry read, numeric-aware version sort, SSH guard, primary+fallback+`ENOENT`→`missing`)
- `packages/host/open-in-app/src/icons.at` ← `src/icons.ts` (macOS `plutil`/`sips`, Windows PowerShell script, Linux desktop entry icon)
- `packages/host/open-in-app/src/index.at` ← `src/index.ts` (3 `webServer` routes behind `connection.requestRejection`, 405/415/413/400/404/502/200, icon cache, stale-launcher single refresh)

## Acceptance Summary

- `check-source 280`: PASS (`manifests=397 vendor=9 symbols=29`)
- `compare 280`: PASS (`vitest=63/63 auto_cases=3 traces=3 bin_sha256=0802f2c6113a5a95`)
- `unittest tests.test_dsh_280_host_open_in_app`: PASS (`Ran 4 tests in 1634.723s — OK`, 5/5 mutations killed with `TS vs Auto divergence`)
- Independent read-only review (`5476ca3e`): `VERDICT: PASS` (0 blockers, 5 non-blocking notes)
- Note: Closes `packages/host/*` 100%. Pre-existing `PLAN-034`'s `packages/util/launch-environment` (`launch_environment`) was preserved untouched and reused directly.
