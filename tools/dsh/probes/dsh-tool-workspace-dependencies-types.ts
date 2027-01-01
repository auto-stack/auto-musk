// Type-only verification probe for PLAN-264 (`@deepseek-ai/dsh-tool-workspace-dependencies`).
import {
  name,
  inject,
  Config,
  parsePrimaryRuntime,
  readPrimaryRuntime,
  primaryRuntimePythonAliases,
  copyPrimaryRuntime,
  workspaceDependencyPaths,
  resolvePrimaryRuntime,
  installPrimaryRuntime,
  apply,
  type Config as ToolWorkspaceDepsConfig,
  type PrimaryRuntimeManifest,
  type WorkspaceDependencies,
} from './rc/packages/skill/tool-workspace-dependencies/src/index.ts'

export type CheckToolWorkspaceDepsTypes = [
  ToolWorkspaceDepsConfig,
  PrimaryRuntimeManifest,
  WorkspaceDependencies,
]
export {
  name,
  inject,
  Config,
  parsePrimaryRuntime,
  readPrimaryRuntime,
  primaryRuntimePythonAliases,
  copyPrimaryRuntime,
  workspaceDependencyPaths,
  resolvePrimaryRuntime,
  installPrimaryRuntime,
  apply,
}
