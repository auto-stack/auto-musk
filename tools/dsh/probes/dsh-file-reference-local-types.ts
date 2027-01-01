// Type-only verification probe for PLAN-269 (`@deepseek-ai/dsh-file-reference-local`).
import {
  DEFAULT_FILE_SEARCH_EXCLUDED_DIRECTORIES,
  DEFAULT_FILE_SEARCH_MAX_ENTRIES,
  DEFAULT_FILE_SEARCH_MAX_RESULTS,
  FILE_REFERENCE_PROMPT,
  LocalFileReferenceService,
  WorkspaceFileSearch,
  activeAtToken,
  formatFileMention,
  type Config,
  type FileSearchConfig,
} from './rc/packages/context/file-reference-local/src/index.ts'

export type CheckFileRefLocalTypes = [Config, FileSearchConfig]
export {
  DEFAULT_FILE_SEARCH_EXCLUDED_DIRECTORIES,
  DEFAULT_FILE_SEARCH_MAX_ENTRIES,
  DEFAULT_FILE_SEARCH_MAX_RESULTS,
  FILE_REFERENCE_PROMPT,
  LocalFileReferenceService,
  WorkspaceFileSearch,
  activeAtToken,
  formatFileMention,
}
