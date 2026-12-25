import WebServer, {
  bindUrlHost,
  isLoopbackHost,
  isWildcardHost,
  normalizeBindAddress,
  renderIndexInjections,
} from './rc/packages/host/webserver/src/index.ts'
import type {
  Config,
  IndexInjection,
  IndexInjectionPlacement,
  TlsConfig,
  WebResource,
  WebResourceRoute,
  WebRoute,
  WebRouteKind,
  WebUpgradeRoute,
} from './rc/packages/host/webserver/src/index.ts'

export function checkSignatures(
  cfg: Config,
  tls: TlsConfig,
  inj: IndexInjection,
  placement: IndexInjectionPlacement,
  kind: WebRouteKind,
  route: WebRoute,
  res: WebResource,
  resRoute: WebResourceRoute,
  upRoute: WebUpgradeRoute,
): void {
  void [
    WebServer,
    bindUrlHost,
    isLoopbackHost,
    isWildcardHost,
    normalizeBindAddress,
    renderIndexInjections,
    cfg,
    tls,
    inj,
    placement,
    kind,
    route,
    res,
    resRoute,
    upRoute,
  ]
}
