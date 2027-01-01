# PLAN-262: `@deepseek-ai/dsh-web-search-deepseek`

- **Status**: Completed (archived)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-web-search-deepseek` (3/3 closure)
- **Depends On**: `022`, `027`, `034`, `052`, `056`, `080`, `119`, `124`, `129`
- **Sources**:
  - `packages/web/web-search-deepseek/src/types.ts` (`56ddd668b1958ec02698e9ed485217a6fbef0d62`)
  - `packages/web/web-search-deepseek/src/provider.ts` (`184de68199f7b8f1539486ef896302dd1cecf990`)
  - `packages/web/web-search-deepseek/src/index.ts` (`af7fad61a57483a82659d8c67003bf56b9a9656a`)
- **Specs**:
  - `packages/web/web-search-deepseek/tests/deepseek.spec.ts` (`123e66e82947b685d7a60aead72e7fb8b42825ed`)
  - `packages/web/web-search-deepseek/tests/egress.spec.ts` (`d37bb838c6e24a660cc990d3ad084f0c051b7950`)
  - `packages/web/web-search-deepseek/tests/redirect.spec.ts` (`e42446e6ec6ca1028b55c706d853251d0e9199bf`)
  - `packages/web/web-search-deepseek/tests/settings.spec.ts` (`a9994acc5dbf43ebdc4e19728ea121c5b1d3c87e`)

## Scope
- Pure Auto port of `types.ts`, `provider.ts`, and `index.ts`:
  - Constants (`DEEPSEEK_PROVIDER_ID`, `DEEPSEEK_DEFAULT_BASE_URL`, `DEEPSEEK_DEFAULT_MODEL`, `DEEPSEEK_DEFAULT_API_VERSION`, `DEEPSEEK_DEFAULT_MAX_TOKENS`, `DEEPSEEK_DEFAULT_MAX_USES`, `WEB_SEARCH_DEEPSEEK_SETTINGS_NAMESPACE`, `name`, `inject`, `Config`).
  - `citationSnippets`, `mapAnthropicResponse`, `DeepSeekSearchProvider` (8-locale `description`, `available`, `search` with single option snapshot, account token precedence + 401 invalidation, dual API-key headers, `redirect: 'error'`, `recordRequest`, abortable credential resolution, endpoint recovery guidance, strict error mapping).
  - `apply(ctx, config)` (volatile settings thunk, `DEEPSEEK_SEARCH_BASE_URL` launch-env fallback, `agents.currentInitiator()` account route check & request recording, `searchConfigured` readiness check, `ctx.web.registerSearchProvider`).
  - Pure-Auto host seam `set_web_search_deepseek_host` / `reset_web_search_deepseek_host` for native `fetch`.
