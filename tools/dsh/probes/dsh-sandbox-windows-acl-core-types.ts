// Type-check probe for PLAN-196 (`@deepseek-ai/dsh-sandbox-windows-acl` Slice 1/2).
import { workspaceWriteSid, tempWriteSid } from './rc/packages/sandbox/sandbox-windows-acl/src/workspace-sid.ts'
import { isTempRootInsideWorkspace, assertTempRootOutsideWorkspace, assertPrivateTempDisjoint } from './rc/packages/sandbox/sandbox-windows-acl/src/path-boundary.ts'
import { getTempPath, isInvalidHandle, sameSidAt, win32, win32Sync } from './rc/packages/sandbox/sandbox-windows-acl/src/ffi.ts'
import { createRestrictedToken, findLogonSid, makeWellKnownSid, openCurrentProcessToken, restrictTokenIntegrity, setTokenDefaultDaclGrant } from './rc/packages/sandbox/sandbox-windows-acl/src/token.ts'
import { buildExplicitAccess, buildLowLabelAcl, grantWrite, lockFilePath, revokeWrite, withPathLock } from './rc/packages/sandbox/sandbox-windows-acl/src/acl.ts'

export type CheckWindowsAclCoreTypes = [
  typeof workspaceWriteSid,
  typeof tempWriteSid,
  typeof isTempRootInsideWorkspace,
  typeof assertTempRootOutsideWorkspace,
  typeof assertPrivateTempDisjoint,
  typeof getTempPath,
  typeof isInvalidHandle,
  typeof sameSidAt,
  typeof win32,
  typeof win32Sync,
  typeof createRestrictedToken,
  typeof findLogonSid,
  typeof makeWellKnownSid,
  typeof openCurrentProcessToken,
  typeof restrictTokenIntegrity,
  typeof setTokenDefaultDaclGrant,
  typeof buildExplicitAccess,
  typeof buildLowLabelAcl,
  typeof grantWrite,
  typeof lockFilePath,
  typeof revokeWrite,
  typeof withPathLock,
]
