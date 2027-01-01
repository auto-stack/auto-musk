# PLAN-258: `@deepseek-ai/dsh-typert-loader`

- **Status**: Completed (archived)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-typert-loader` (1/1 closure, `bundle/base` dependency)
- **Depends On**: `022`, `027`, `030`, `041`, `044`, `dsh-typert-registry`
- **Source**: `packages/typert/loader/src/index.ts` (`cd4e582c737d4feb4bc83aba05044ebee6704b28`)
- **Specs**:
  - `packages/typert/loader/tests/loader.spec.ts` (`14349256596831a3911d2b27c7532af86937cbc`)
  - `packages/typert/loader/tests/lazy-info.spec.ts` (`7d09ff9e991f96475444972fe71ea71ab802b655`)

## Scope
- Pure Auto mirror of `TYPERT_HOST_EXPORT`, `name`, `inject`, `Config`, `validateTypertManifest` (lazy descriptor inspection without invoking getters), `typertExportOf`, and `apply` (incremental dirty-set reconciliation, microtask flush, activation `AggregateError`, steady-state error containment, and `pluginPackages`/host resolver seam).
- Full parity probe (`tools/dsh/probes/dsh-typert-loader.ts`), type probe (`tools/dsh/probes/dsh-typert-loader-types.ts`), and 4-test unittest with 5 logic mutations.
