// Strict TypeScript type-surface probe for `@deepseek-ai/dsh-client-connection` Batch 1 (PLAN-230).
import { API_PATH } from './rc/packages/client/connection/src/api-path.ts'
import { CONNECT_PATH, type ConnectionInteractions } from './rc/packages/client/connection/src/connect-protocol.ts'
import { isLoopbackHostname } from './rc/packages/client/connection/src/loopback-hostname.ts'
import { RpcId, transportError, type ConnectionRpcResult, type ConnectionTrustRequest } from './rc/packages/client/connection/src/rpc.ts'
import { ConnectionRecoveryConfigSchema, resolveConnectionConfig, type ConnectionRecoveryConfig } from './rc/packages/client/connection/src/recovery-config.ts'
import {
  clientRequestSchema,
  rpcErrorSchema,
  rpcIdSchema,
  rpcMessageSchema,
  rpcResultSchema,
  serverResponseSchema,
} from './rc/packages/client/connection/src/rpc-schema.ts'
import { Peer, type PeerOptions } from './rc/packages/client/connection/src/peer.ts'
import {
  assertTrustedAuthority,
  isRemoteAuthority,
  isTrustedApiRequest,
} from './rc/packages/client/connection/src/api-request-trust.ts'
import { BrowserAuth } from './rc/packages/client/connection/src/browser-auth.ts'

export type AssertApiPath = typeof API_PATH
export type AssertConnectPath = typeof CONNECT_PATH
export type AssertInteractions = ConnectionInteractions
export type AssertLoopback = typeof isLoopbackHostname
export type AssertRpcId = typeof RpcId
export type AssertTransportError = typeof transportError
export type AssertRpcResult = ConnectionRpcResult<string>
export type AssertTrustReq = ConnectionTrustRequest
export type AssertRecoveryCfg = ConnectionRecoveryConfig
export type AssertRecoverySchema = typeof ConnectionRecoveryConfigSchema
export type AssertResolveRecovery = typeof resolveConnectionConfig
export type AssertSchemas = [
  typeof rpcIdSchema,
  typeof rpcErrorSchema,
  typeof rpcResultSchema,
  typeof clientRequestSchema,
  typeof serverResponseSchema,
  typeof rpcMessageSchema,
]
export type AssertPeer = [typeof Peer, PeerOptions]
export type AssertTrust = [typeof assertTrustedAuthority, typeof isRemoteAuthority, typeof isTrustedApiRequest]
export type AssertBrowserAuth = typeof BrowserAuth
