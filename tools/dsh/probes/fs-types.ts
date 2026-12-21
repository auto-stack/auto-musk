import {
  FS_ERROR_CODES,
  FileSystem,
  FsError,
  FsTargetKey,
  FsVersion,
  fsErrorFromErrno,
} from '@deepseek-ai/dsh-fs'
import type {
  FsDeleteOutcome,
  FsDirEntry,
  FsEditOutcome,
  FsEditRequest,
  FsErrorCode,
  FsInfo,
  FsMoveOutcome,
  FsObservation,
  FsPathInfo,
  FsTarget,
  FsWriteIntent,
  FsWriteOutcome,
} from '@deepseek-ai/dsh-fs'

export type _CheckFs = {
  fs: FileSystem
  err: FsError
  code: FsErrorCode
  target: FsTarget
  info: FsInfo
  pathInfo: FsPathInfo
  entry: FsDirEntry
  obs: FsObservation
  intent: FsWriteIntent
  writeOut: FsWriteOutcome
  editReq: FsEditRequest
  editOut: FsEditOutcome
  delOut: FsDeleteOutcome
  moveOut: FsMoveOutcome
}

export const _checkFns = {
  FS_ERROR_CODES,
  FsTargetKey,
  FsVersion,
  fsErrorFromErrno,
}
