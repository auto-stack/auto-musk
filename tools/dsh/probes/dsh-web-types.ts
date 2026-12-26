import WebRuntime, {
  WebError,
  type WebFetchBody,
  type WebFetchProvider,
  type WebFetchRequest,
  type WebFetchResult,
  type WebProviderInfo,
  type WebProviderList,
  type WebSearchProvider,
  type WebSearchRequest,
  type WebSearchResult,
  type WebSearchSource,
} from './rc/packages/web/web/src/index.ts'

export function checkSignatures(
  body: WebFetchBody,
  fp: WebFetchProvider,
  fr: WebFetchRequest,
  fres: WebFetchResult,
  info: WebProviderInfo,
  list: WebProviderList,
  sp: WebSearchProvider,
  sr: WebSearchRequest,
  sres: WebSearchResult,
  src: WebSearchSource,
): void {
  const err = new WebError('boom', 'WEB_INVALID_URL')
  void [WebRuntime, err, body, fp, fr, fres, info, list, sp, sr, sres, src]
}
