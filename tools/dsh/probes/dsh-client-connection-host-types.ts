// Strict TypeScript type-surface probe for `@deepseek-ai/dsh-client-connection` Batch 2 (PLAN-231).
import { DEFAULT_MAX_REQUEST_BODY_BYTES, bridge } from './rc/packages/client/connection/src/http-bridge.ts'
import { HostConnectionService } from './rc/packages/client/connection/src/rpc-host.ts'
import { Config, apply, inject, name, type ConnectionConfig } from './rc/packages/client/connection/src/index.ts'

export type AssertMaxBytes = typeof DEFAULT_MAX_REQUEST_BODY_BYTES
export type AssertBridge = typeof bridge
export type AssertHostConn = typeof HostConnectionService
export type AssertName = typeof name
export type AssertInject = typeof inject
export type AssertConfig = typeof Config
export type AssertConfigType = ConnectionConfig
export type AssertApply = typeof apply
