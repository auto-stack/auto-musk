# PLAN-263: `@deepseek-ai/dsh-web-deepseek-api`

- **Status**: Completed (archived)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-web-deepseek-api` (4/4 closure — **closes `packages/web/*` 100%**)
- **Depends On**: `022`, `027`, `030`, `034`, `048`, `052`, `056`, `080`, `119`, `120`, `124`, `125`, `129`
- **Sources**:
  - `packages/web/web-deepseek-api/src/transport.ts` (`1f61e36381365d5262155842bf0b97d16cc03f04`)
  - `packages/web/web-deepseek-api/src/fetch.ts` (`17286454dc61fc92b54616581a84715cfeebe14c`)
  - `packages/web/web-deepseek-api/src/search.ts` (`5ba5d69ae710689a94505580c76ed60686919ef8`)
  - `packages/web/web-deepseek-api/src/index.ts` (`555bab178b2a3ad5fc721e7fe98de2cbfa308abf`)
- **Specs** (8 `.spec.ts` files; excludes `.e2e.ts` and helper modules `guidance.ts`/`routes.ts`):
  - `composition.spec.ts`, `credential-resolution.spec.ts`, `credentials.spec.ts`, `egress.spec.ts`, `fetch.spec.ts`, `redirect.spec.ts`, `search.spec.ts`, `transport.spec.ts`

## Scope
- Pure Auto port of `transport.ts`, `fetch.ts`, `search.ts`, and `index.ts` with `set_web_deepseek_api_host` seam for `fetch`, `performance.now`, `setTimeout`, and `clearTimeout`.
- Closes `packages/web/*` 100% (`web`, `web-fetch-http`, `tool-web`, `web-search-deepseek`, `web-deepseek-api`).
