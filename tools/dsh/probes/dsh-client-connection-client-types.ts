// Strict TypeScript type-surface probe for `@deepseek-ai/dsh-client-connection` Batch 3 (PLAN-232).
import { randomUuid } from './rc/packages/client/connection/src/client/random-uuid.ts'
import { RpcId, resultOf, transportError } from './rc/packages/client/connection/src/client/api.ts'
import { openConnectionWebSocket, type ConnectionWebSocket, type ConnectionWebSocketFactory } from './rc/packages/client/connection/src/client/socket.ts'
import { createWebConnectionRpc, type RpcFetch, type RpcStreamOpen } from './rc/packages/client/connection/src/client/rpc.ts'
import { ConnectionController, type ConnectionGeneration, type ConnectionGenerationSource, type ConnectionHostInfo, type ConnectionRecoveryConfig, type ConnectionSinks, type ConnectionState } from './rc/packages/client/connection/src/client/connection.ts'
import { apply, inject, installConnection, type ClientTransportHooks, type ConnectionHandle, type ConnectionInstallOptions, type ConnectionLoop } from './rc/packages/client/connection/src/client/index.ts'

export type AssertRandomUuid = typeof randomUuid
export type AssertRpcId = typeof RpcId
export type AssertResultOf = typeof resultOf
export type AssertTransportError = typeof transportError
export type AssertOpenWs = typeof openConnectionWebSocket
export type AssertWs = ConnectionWebSocket
export type AssertWsFactory = ConnectionWebSocketFactory
export type AssertCreateRpc = typeof createWebConnectionRpc
export type AssertRpcFetch = RpcFetch
export type AssertRpcStreamOpen = RpcStreamOpen
export type AssertController = typeof ConnectionController
export type AssertGen = ConnectionGeneration
export type AssertGenSource = ConnectionGenerationSource
export type AssertHostInfo = ConnectionHostInfo
export type AssertRecoveryCfg = ConnectionRecoveryConfig
export type AssertSinks = ConnectionSinks
export type AssertState = ConnectionState
export type AssertInject = typeof inject
export type AssertInstall = typeof installConnection
export type AssertApply = typeof apply
export type AssertHooks = ClientTransportHooks
export type AssertHandle = ConnectionHandle
export type AssertInstallOpts = ConnectionInstallOptions
export type AssertLoop = ConnectionLoop
