// Behavioral trace probe for PLAN-196 (`@deepseek-ai/dsh-sandbox-windows-acl` Slice 1/2).
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { requireKoffi } from './rc/packages/subprocess/win32-process/src/koffi.ts'
import { tempWriteSid, workspaceWriteSid } from './rc/packages/sandbox/sandbox-windows-acl/src/workspace-sid.ts'
import { assertPrivateTempDisjoint, assertTempRootOutsideWorkspace, isTempRootInsideWorkspace } from './rc/packages/sandbox/sandbox-windows-acl/src/path-boundary.ts'
import { allocBytes, decodePtrAt, getTempPath, isInvalidHandle, sameSidAt } from './rc/packages/sandbox/sandbox-windows-acl/src/ffi.ts'
import type { NativePtr, Win32Bindings } from './rc/packages/sandbox/sandbox-windows-acl/src/ffi.ts'
import { createRestrictedToken, findLogonSid, makeWellKnownSid, openCurrentProcessToken, restrictTokenIntegrity, setTokenDefaultDaclGrant } from './rc/packages/sandbox/sandbox-windows-acl/src/token.ts'
import { buildExplicitAccess, buildLowLabelAcl, grantWrite, lockFilePath, revokeWrite, withPathLock } from './rc/packages/sandbox/sandbox-windows-acl/src/acl.ts'
import * as abi from './rc/packages/sandbox/sandbox-windows-acl/src/win32-abi.ts'

const koffi = requireKoffi()

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function craftSid(revision: number, count: number, a5: number, sub0?: number): NativePtr {
  const sid = allocBytes(sub0 === undefined ? 8 : 12)
  koffi.encode(sid, 'uint8', revision)
  koffi.encode(sid, 1, 'uint8', count)
  koffi.encode(sid, 7, 'uint8', a5)
  if (sub0 !== undefined) koffi.encode(sid, 8, 'uint32', sub0)
  return sid
}

function makeStubApi(state: {
  lastErr: number
  tempMode: string
  tempDir?: string
  closeCount: number
  stiCount: number
  freeCount: number
  lockCount: number
  unlockCount: number
  setSecCount: number
  lastRestrictCount: number
  lastEntryCount: number
  lastSetInfo: number
  secMode: string
  logonSidPtr: NativePtr
}): Win32Bindings {
  const sidLengths = new Map<unknown, number>([[state.logonSidPtr, 12]])
  return {
    getLastError: () => state.lastErr,
    formatMessageW: (_f: number, _s: null, _id: number, _l: number, buf: Buffer) => {
      const t = 'access denied'
      buf.write(t, 'utf16le')
      return t.length
    },
    getTempPathW: (_len: number, buf: Buffer) => {
      if (state.tempMode === 'zero') return 0
      if (state.tempMode === 'overflow') return 300
      const p = state.tempDir ?? 'C:\\TEMP'
      buf.write(p, 'utf16le')
      return p.length
    },
    openProcess: () => 101n as NativePtr,
    openProcessToken: (_p: NativePtr, _a: number, slot: NativePtr) => {
      koffi.encode(slot, 'uint64', 202n)
      return 1
    },
    closeHandle: () => { state.closeCount += 1; return 1 },
    getTokenInformation: (_tok: NativePtr, cls: number, buf: Buffer | null, _len: number, needed: NativePtr) => {
      if (cls === abi.TokenGroups) {
        const total = abi.TOKEN_GROUPS_OFFSET + abi.SID_AND_ATTRIBUTES_SIZE
        koffi.encode(needed, 'uint32', total)
        if (buf === null) return 0
        buf.writeUInt32LE(1, 0)
        buf.writeBigUInt64LE(koffi.address(state.logonSidPtr), 8)
        buf.writeUInt32LE(abi.SE_GROUP_LOGON_ID >>> 0, 16)
        return 1
      }
      if (cls === abi.TokenDefaultDacl) {
        koffi.encode(needed, 'uint32', 8)
        if (buf === null) return 0
        buf.writeBigUInt64LE(9002n, 0)
        return 1
      }
      return 0
    },
    getLengthSid: (s: NativePtr) => sidLengths.get(s) ?? 12,
    copySid: () => 1,
    createWellKnownSid: () => 1,
    isValidSid: () => 1,
    setTokenInformation: () => { state.stiCount += 1; return 1 },
    createRestrictedToken: (_t: NativePtr, _fl: number, _dc: number, _ds: null, _pc: number, _pd: null, rc: number, _rs: Buffer, slot: NativePtr) => {
      state.lastRestrictCount = rc
      koffi.encode(slot, 'uint64', 303n)
      return 1
    },
    setEntriesInAclW: (cnt: number, _e: Buffer, _o: NativePtr | null, slot: NativePtr) => {
      state.lastEntryCount = cnt
      koffi.encode(slot, 'uint64', 404n)
      return 0
    },
    localAlloc: (_fl: number, len: number) => allocBytes(len),
    localFree: () => { state.freeCount += 1; return null as unknown as NativePtr },
    initializeAcl: () => 1,
    addMandatoryAce: () => 1,
    createFileW: () => 505n as NativePtr,
    lockFileEx: () => { state.lockCount += 1; return 1 },
    unlockFileEx: () => { state.unlockCount += 1; return 1 },
    getNamedSecurityInfoW: (_p: string, _ot: number, _si: number, _o: NativePtr, _g: NativePtr, dacl: NativePtr, sacl: NativePtr, desc: NativePtr) => {
      if (state.secMode === 'null_dacl') {
        koffi.encode(dacl, 'uint64', 0n)
        koffi.encode(sacl, 'uint64', 0n)
        koffi.encode(desc, 'uint64', 606n)
      }
      return 0
    },
    setNamedSecurityInfoW: (_p: string, _ot: number, info: number) => {
      state.lastSetInfo = info
      state.setSecCount += 1
      return 0
    },
  } as unknown as Win32Bindings
}

async function main(): Promise<void> {
  // Case 1: workspaceWriteSid, tempWriteSid, path-boundary
  const w1 = workspaceWriteSid('C:\\Users\\agent\\repo')
  const w2 = workspaceWriteSid('C:\\Users\\agent\\repo')
  const wa = workspaceWriteSid('C:\\Users\\agent\\repo-a')
  const wb = workspaceWriteSid('C:\\Users\\agent\\repo-b')
  const wUp = workspaceWriteSid('C:\\Repo')
  const wLo = workspaceWriteSid('c:\\repo')
  const t1 = tempWriteSid('C:\\Users\\agent\\AppData\\Local\\Temp\\dsh-abc123')
  const tw = workspaceWriteSid('C:\\Users\\agent\\AppData\\Local\\Temp\\dsh-abc123')

  const scratch = mkdtempSync(join(tmpdir(), 'dsh-196-pb-'))
  try {
    const ws = join(scratch, 'ws')
    const nested = join(ws, 'temp')
    const sibling = join(scratch, 'sibling-temp')
    mkdirSync(nested, { recursive: true })
    mkdirSync(sibling, { recursive: true })

    const inSelf = isTempRootInsideWorkspace(ws, ws)
    const inNested = isTempRootInsideWorkspace(ws, nested)
    const inParent = isTempRootInsideWorkspace(ws, scratch)
    let threwNested = false
    try { assertTempRootOutsideWorkspace(ws, nested) } catch (e) { threwNested = String(e).includes('temp root must be outside the workspace') }
    let threwDisjoint1 = false
    try { assertPrivateTempDisjoint([ws], nested) } catch (e) { threwDisjoint1 = String(e).includes('must be disjoint') }
    let threwDisjoint2 = false
    try { assertPrivateTempDisjoint([nested], ws) } catch (e) { threwDisjoint2 = String(e).includes('must be disjoint') }
    assertPrivateTempDisjoint([ws], sibling)

    emit('case_1_sid_and_boundary', 1, 'sid', {
      w1, wStable: w1 === w2, wDistinct: wa !== wb, wCaseSensitive: wUp !== wLo,
      t1, tSeparated: t1 !== tw, grantMask: abi.GRANT_MASK,
    })
    emit('case_1_sid_and_boundary', 2, 'boundary', {
      inSelf, inNested, inParent, threwNested, threwDisjoint1, threwDisjoint2,
    })
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
  console.log('CASE_PASS|case_1_sid_and_boundary')

  // Case 2: ffi + token
  const st = {
    lastErr: 5, tempMode: 'ok', closeCount: 0, stiCount: 0, freeCount: 0,
    lockCount: 0, unlockCount: 0, setSecCount: 0, lastRestrictCount: 0,
    lastEntryCount: 0, lastSetInfo: 0, secMode: 'null_dacl',
    logonSidPtr: craftSid(1, 1, 5, 1),
  }
  const api = makeStubApi(st)
  const tpOk = getTempPath(api)
  st.tempMode = 'zero'
  let tpZeroApi = ''
  try { getTempPath(api) } catch (e) { tpZeroApi = (e as { api?: string }).api ?? '' }
  st.tempMode = 'overflow'
  let tpOvCode = 0
  try { getTempPath(api) } catch (e) { tpOvCode = (e as { win32Code?: number }).win32Code ?? 0 }
  st.tempMode = 'ok'

  const buf8 = Buffer.alloc(8)
  const decNull = decodePtrAt(buf8, 0)
  buf8.writeBigUInt64LE(42n, 0)
  const dec42 = decodePtrAt(buf8, 0)

  const sRev1 = craftSid(1, 0, 0)
  const sRev2 = craftSid(2, 0, 0)
  const sOver = craftSid(1, abi.SID_MAX_SUB_AUTHORITIES + 1, 0)
  const sOk = craftSid(1, 1, 5, 42)
  const leftOff = allocBytes(16)
  const rightOff = allocBytes(16)
  koffi.encode(leftOff, 0, 'uint32', 0x11111111)
  koffi.encode(rightOff, 0, 'uint32', 0x22222222)
  for (let i = 0; i < 12; i++) {
    const b = koffi.decode(sOk, i, 'uint8') as number
    koffi.encode(leftOff, 4 + i, 'uint8', b)
    koffi.encode(rightOff, 4 + i, 'uint8', b)
  }

  emit('case_2_ffi_and_token', 1, 'ffi', {
    tpOk, tpZeroApi, tpOvCode,
    invNull: isInvalidHandle(null), invZero: isInvalidHandle(0n as NativePtr),
    invMax: isInvalidHandle(0xFFFFFFFFFFFFFFFFn as NativePtr), invValid: isInvalidHandle(42n as NativePtr),
    decNullIsNull: decNull === null, dec42Valid: dec42 !== null,
    sameRevMismatch: sameSidAt(sRev1, 0, sRev2, 0),
    sameOverMax: sameSidAt(sOver, 0, sOver, 0),
    sameOffsetTrue: sameSidAt(leftOff, 4, rightOff, 4),
    sameOffsetFalse: sameSidAt(leftOff, 0, rightOff, 0),
  })

  const tok = openCurrentProcessToken(api)
  const logon = findLogonSid(api, tok)
  const world = makeWellKnownSid(api, 1)
  const low = makeWellKnownSid(api, 66)
  const wsSid = craftSid(1, 2, 4, 99)
  createRestrictedToken(api, tok, logon, [], { world }, 'read-only')
  const rcRo = st.lastRestrictCount
  let wwErr = false
  try { createRestrictedToken(api, tok, logon, [], { world }, 'workspace-write') } catch (e) { wwErr = String(e).includes('requires at least one write SID') }
  createRestrictedToken(api, tok, logon, [wsSid], { world }, 'workspace-write')
  const rcWw = st.lastRestrictCount
  setTokenDefaultDaclGrant(api, tok, world)
  restrictTokenIntegrity(api, tok, low)
  emit('case_2_ffi_and_token', 2, 'token', {
    rcRo, wwErr, rcWw, stiCount: st.stiCount, freeCount: st.freeCount,
  })
  console.log('CASE_PASS|case_2_ffi_and_token')

  // Case 3: acl
  const lockScratch = mkdtempSync(join(tmpdir(), 'dsh-196-lock-'))
  try {
    const st3 = {
      lastErr: 5, tempMode: 'ok', tempDir: lockScratch, closeCount: 0, stiCount: 0, freeCount: 0,
      lockCount: 0, unlockCount: 0, setSecCount: 0, lastRestrictCount: 0,
      lastEntryCount: 0, lastSetInfo: 0, secMode: 'null_dacl',
      logonSidPtr: craftSid(1, 1, 5, 1),
    }
    const api3 = makeStubApi(st3)
    const lp1 = lockFilePath(api3, 'C:\\Repo')
    const lp2 = lockFilePath(api3, 'c:\\repo')
    const sid3 = craftSid(1, 1, 4, 77)
    const low3 = craftSid(1, 1, 16, 4096)
    const world3 = craftSid(1, 1, 1, 0)
    const ea = buildExplicitAccess(sid3, abi.GRANT_ACCESS, abi.GRANT_MASK, abi.SUB_CONTAINERS_AND_OBJECTS_INHERIT)
    const lowAcl = buildLowLabelAcl(api3, low3)
    const lockOk = withPathLock(api3, 'C:\\Repo', () => 'locked-ok')
    let lockThrew = false
    try { withPathLock(api3, 'C:\\Repo', () => { throw new Error('action-boom') }) } catch (e) { lockThrew = (e as Error).message === 'action-boom' }

    emit('case_3_acl_grant_and_revoke', 1, 'ea_and_lock', {
      lockCaseInsensitive: lp1 === lp2,
      lockHasDir: lp1.includes('dsh-acl-locks'),
      eaMask: ea.readUInt32LE(0),
      eaMode: ea.readUInt32LE(4),
      lowAclLen: lowAcl === null ? 0 : (abi.ACL_HEADER_SIZE + abi.MANDATORY_ACE_OVERHEAD + 12),
      lockOk, lockThrew,
      lockCount: st3.lockCount, unlockCount: st3.unlockCount, closeCount: st3.closeCount,
    })

    grantWrite(api3, 'C:\\Repo', sid3, low3, world3)
    const gwEntries = st3.lastEntryCount
    const gwInfo = st3.lastSetInfo
    const revNull = revokeWrite(api3, 'C:\\Repo', sid3)
    emit('case_3_acl_grant_and_revoke', 2, 'grant_and_revoke', {
      gwEntries, gwInfo, revNull, setSecCount: st3.setSecCount,
    })
  } finally {
    rmSync(lockScratch, { recursive: true, force: true })
  }
  console.log('CASE_PASS|case_3_acl_grant_and_revoke')
}

await main()
console.log('ALL_SPEC_PASS|3')
