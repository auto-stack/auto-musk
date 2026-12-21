import type { DispatcherOptions, ProxyRoute } from '@deepseek-ai/dsh-http-proxy'
import {
  clearedProxyEnv,
  createRouteDispatcher,
  installProxyFromEnvironment,
  proxyEnvironmentForChild,
  proxyRouteFor,
} from '@deepseek-ai/dsh-http-proxy'

const _typeCheck = (opts: DispatcherOptions, route: ProxyRoute) => ({ opts, route })

export const _checkHttpProxyTypes = {
  _typeCheck,
  clearedProxyEnv,
  createRouteDispatcher,
  installProxyFromEnvironment,
  proxyEnvironmentForChild,
  proxyRouteFor,
}
