// Type-only verification probe for PLAN-254 (`@deepseek-ai/dsh-mcp-manager`).
import McpServerManager, {
  type Config,
  type McpManagedServerEntry,
  type McpManagedServerStatus,
  type McpManagedServerView,
  type McpServerRegistration,
} from './rc/packages/mcp/mcp-manager/src/index.ts'

export type CheckMcpManagerTypes = [
  Config,
  McpManagedServerEntry,
  McpManagedServerStatus,
  McpManagedServerView,
  McpServerRegistration,
]

export { McpServerManager }
