// Type-check probe for PLAN-197 (`@deepseek-ai/dsh-sandbox-windows-acl` Slice 2/2).
import type { Context } from '@deepseek-ai/cordis'
import {
  ACL_DIAGNOSIS_SKILL,
  AclSandbox,
  AclWriteGrant,
  assertTempRootOutsideWorkspace,
  isTempRootInsideWorkspace,
  registerAclDiagnosisSkill,
  tempWriteSid,
  workspaceWriteSid,
} from './rc/packages/sandbox/sandbox-windows-acl/src/index.ts'
import {
  spawnSandboxed,
  spawnSandboxedInherited,
  waitForExit,
} from './rc/packages/sandbox/sandbox-windows-acl/src/spawn.ts'
import type {
  AclSandboxChild,
  AclSandboxChildResult,
  AclSandboxOptions,
  AclSandboxSpawnOptions,
} from './rc/packages/sandbox/sandbox-windows-acl/src/index.ts'
import type {
  SpawnedInherited,
  SpawnedNative,
} from './rc/packages/sandbox/sandbox-windows-acl/src/spawn.ts'
import type { Win32Bindings } from './rc/packages/sandbox/sandbox-windows-acl/src/ffi.ts'

export type _SkillName = typeof ACL_DIAGNOSIS_SKILL
export type _RegFn = (ctx: Context) => void
export type _CheckReg = typeof registerAclDiagnosisSkill extends _RegFn ? true : false
export type _CheckGrant = typeof AclWriteGrant.create
export type _CheckSandbox = new (opts: AclSandboxOptions) => AclSandbox
export type _CheckSpawnOpts = AclSandboxSpawnOptions
export type _CheckChild = AclSandboxChild
export type _CheckChildRes = AclSandboxChildResult
export type _CheckSpawned = SpawnedNative | SpawnedInherited
export type _CheckSpawnFns = [typeof spawnSandboxed, typeof spawnSandboxedInherited, typeof waitForExit]
export type _CheckSids = [typeof workspaceWriteSid, typeof tempWriteSid]
export type _CheckBoundary = [typeof isTempRootInsideWorkspace, typeof assertTempRootOutsideWorkspace]
export type _CheckApi = Win32Bindings
