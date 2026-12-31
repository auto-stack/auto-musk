// Type-only verification probe for PLAN-252 (`@deepseek-ai/dsh-mcp-client` Slice 1/2).
import type {
  McpCloseResult,
  McpConnectionStatus,
  McpProbeFailure,
  McpProbeResult,
  McpProbeStage,
  McpProbeSuccess,
} from './rc/packages/mcp/mcp-client/src/types.ts'
import { describeError, McpLocalError, redactSecrets } from './rc/packages/mcp/mcp-client/src/diagnostic.ts'
import { withDeadline } from './rc/packages/mcp/mcp-client/src/deadline.ts'
import {
  assertTemplateSyntax,
  credentialRefsIn,
  MissingTemplateValue,
  resolveTemplateString,
} from './rc/packages/mcp/mcp-client/src/templates.ts'
import { registerServerContext, type ServerContext } from './rc/packages/mcp/mcp-client/src/server-context.ts'
import { McpTemplateBinding } from './rc/packages/mcp/mcp-client/src/credentials.ts'
import {
  connectionStatusIn,
  type McpConnectionStatusHandle,
  McpStatusCell,
  registerStatusCell,
} from './rc/packages/mcp/mcp-client/src/status.ts'
import { createTransport } from './rc/packages/mcp/mcp-client/src/transport.ts'
import { McpGeneration } from './rc/packages/mcp/mcp-client/src/generation.ts'

export type CheckMcpClientCoreTypes = [
  McpCloseResult,
  McpConnectionStatus,
  McpProbeFailure,
  McpProbeResult,
  McpProbeStage,
  McpProbeSuccess,
  ServerContext,
  McpConnectionStatusHandle,
]

export {
  describeError,
  McpLocalError,
  redactSecrets,
  withDeadline,
  assertTemplateSyntax,
  credentialRefsIn,
  MissingTemplateValue,
  resolveTemplateString,
  registerServerContext,
  McpTemplateBinding,
  connectionStatusIn,
  McpStatusCell,
  registerStatusCell,
  createTransport,
  McpGeneration,
}
