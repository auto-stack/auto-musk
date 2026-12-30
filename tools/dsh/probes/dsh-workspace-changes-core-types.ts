// Type-check probe for PLAN-184 (`@deepseek-ai/dsh-workspace-changes` core).
import type { NumstatEntry } from './rc/packages/deliverables/workspace-changes/src/numstat.ts'
import type { Comparison } from './rc/packages/deliverables/workspace-changes/src/compare.ts'
import type { Capture } from './rc/packages/deliverables/workspace-changes/src/capture.ts'
import type { GitLimits, GitRunOptions, GitRunResult, GitWorkspace, TreeBlob } from './rc/packages/deliverables/workspace-changes/src/git.ts'
import type { WorkspaceChangedFile, WorkspaceChanges, WorkspaceChangesSummary, WorkspaceDiffHunk, WorkspaceFileDiff } from './rc/packages/deliverables/workspace-changes/src/types.ts'

export type CheckWcCoreTypes = [
  NumstatEntry,
  Comparison,
  Capture,
  GitLimits,
  GitRunOptions,
  GitRunResult,
  GitWorkspace,
  TreeBlob,
  WorkspaceChangedFile,
  WorkspaceChanges,
  WorkspaceChangesSummary,
  WorkspaceDiffHunk,
  WorkspaceFileDiff,
]
