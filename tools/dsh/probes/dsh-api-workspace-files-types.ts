import type { Context } from '@deepseek-ai/cordis'
import {
  WorkspaceFiles,
  type Config,
  type WorkspaceByteRange,
  type WorkspaceByteReadOptions,
  type WorkspaceDirectoryEntry,
  type WorkspaceDirectoryListing,
  type WorkspaceFileBytes,
  type WorkspaceFileChange,
  type WorkspaceFileRange,
  type WorkspaceFileScope,
  type WorkspaceFileSearchMatch,
  type WorkspaceFileSearchRequest,
  type WorkspaceFileSearchResult,
  type WorkspaceFileStat,
  type WorkspaceFileText,
  type WorkspaceFileWatchFrame,
} from './rc/packages/api/workspace-files/src/index.ts'
import { WorkspaceChangeFeed } from './rc/packages/api/workspace-files/src/changes.ts'
import { searchWorkspace, type SearchLimits, type SearchSpec } from './rc/packages/api/workspace-files/src/search.ts'

export type CheckApi = {
  service: typeof WorkspaceFiles
  feed: typeof WorkspaceChangeFeed
  searchFn: typeof searchWorkspace
  cfg: Config
  scope: WorkspaceFileScope
  range: WorkspaceFileRange
  text: WorkspaceFileText
  br: WorkspaceByteRange
  bo: WorkspaceByteReadOptions
  bytes: WorkspaceFileBytes
  de: WorkspaceDirectoryEntry
  dl: WorkspaceDirectoryListing
  sr: WorkspaceFileSearchRequest
  sm: WorkspaceFileSearchMatch
  sres: WorkspaceFileSearchResult
  chg: WorkspaceFileChange
  wf: WorkspaceFileWatchFrame
  stat: WorkspaceFileStat
  sl: SearchLimits
  ss: SearchSpec
  ctx: Context
}
