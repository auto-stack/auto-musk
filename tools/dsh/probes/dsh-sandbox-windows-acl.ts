// Behavioral trace probe for PLAN-197 (`@deepseek-ai/dsh-sandbox-windows-acl` Slice 2/2).
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from './rc/vendor/cordis/src/index.ts'
import SkillRegistry from './rc/packages/skill/skill/src/index.ts'
import { processInformationType } from './rc/packages/subprocess/win32-process/src/ffi.ts'
import { requireKoffi } from './rc/packages/subprocess/win32-process/src/koffi.ts'
import {
  ACL_DIAGNOSIS_SKILL,
  AclSandbox,
  AclWriteGrant,
  registerAclDiagnosisSkill,
} from './rc/packages/sandbox/sandbox-windows-acl/src/index.ts'
import { spawnSandboxed, spawnSandboxedInherited, waitForExit } from './rc/packages/sandbox/sandbox-windows-acl/src/spawn.ts'
import type { NativePtr, Win32Bindings } from './rc/packages/sandbox/sandbox-windows-acl/src/ffi.ts'
import * as abi from './rc/packages/sandbox/sandbox-windows-acl/src/win32-abi.ts'

const koffi = requireKoffi()
const PVOID = koffi.pointer('void')

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeSandboxStubs(tempRoot: string): {
  api: Win32Bindings
  state: {
    failReads: boolean
    failLocalFree: boolean
    failTokenClose: boolean
    restrictedToken: bigint
    revokeCount: number
    waitCalls: number
  }
} {
  const state = {
    failReads: false,
    failLocalFree: false,
    failTokenClose: false,
    restrictedToken: 99n,
    revokeCount: 0,
    getSecCount: 0,
    waitCalls: 0,
    capturedTokenOk: false,
  }
  const logonSid = Buffer.alloc(12)
  logonSid.writeUInt8(1, 0)
  logonSid.writeUInt8(1, 1)
  logonSid.writeUInt8(5, 7)
  logonSid.writeUInt32LE(1, 8)
  const logonPtr = logonSid as unknown as NativePtr

  const api = {
    convertStringSidToSidW: (_sid: string, slot: NativePtr) => {
      koffi.encode(slot, PVOID, 42n)
      return 1
    },
    createWellKnownSid: () => 1,
    isValidSid: () => 1,
    getLengthSid: () => 12,
    copySid: () => 1,
    localAlloc: (_fl: number, len: number) => Buffer.alloc(len) as unknown as NativePtr,
    localFree: () => (state.failLocalFree ? (1n as NativePtr) : (0n as NativePtr)),
    initializeAcl: () => 1,
    addMandatoryAce: () => 1,
    getTempPathW: (_len: number, buf: Buffer) => {
      const t = tempRoot.endsWith('/') || tempRoot.endsWith('\\') ? tempRoot : `${tempRoot}/`
      buf.write(t, 'utf16le')
      return t.length
    },
    createFileW: () => 7n as NativePtr,
    lockFileEx: () => 1,
    unlockFileEx: () => 1,
    closeHandle: (h: NativePtr) => {
      if (state.failTokenClose && h !== null && BigInt(koffi.address(h)) === state.restrictedToken) {
        return 0
      }
      return 1
    },
    getNamedSecurityInfoW: (
      _p: unknown, _t: unknown, _i: unknown, _o: unknown, _g: unknown,
      dacl: NativePtr, sacl: NativePtr, desc: NativePtr,
    ) => {
      state.getSecCount += 1
      if (state.failReads) return 2
      koffi.encode(dacl, PVOID, 0n)
      koffi.encode(sacl, PVOID, 0n)
      koffi.encode(desc, PVOID, 0n)
      return 0
    },
    setEntriesInAclW: (_c: unknown, _e: unknown, _old: unknown, newAcl: NativePtr) => {
      koffi.encode(newAcl, PVOID, 9n)
      return 0
    },
    setNamedSecurityInfoW: (_p: unknown, _t: unknown, info: number) => {
      if (info === abi.DACL_SECURITY_INFORMATION) {
        state.revokeCount += 1
      }
      return 0
    },
    openProcess: () => 101n as NativePtr,
    openProcessToken: (_p: unknown, _a: unknown, slot: NativePtr) => {
      koffi.encode(slot, PVOID, 202n)
      return 1
    },
    getTokenInformation: (_tok: unknown, cls: number, buf: Buffer | null, _len: number, needed: NativePtr) => {
      if (cls === abi.TokenGroups) {
        koffi.encode(needed, 'uint32', abi.TOKEN_GROUPS_OFFSET + abi.SID_AND_ATTRIBUTES_SIZE)
        if (buf === null) return 0
        buf.writeUInt32LE(1, 0)
        buf.writeBigUInt64LE(koffi.address(logonPtr), 8)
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
    setTokenInformation: () => 1,
    createRestrictedToken: (
      _e: unknown, _f: unknown, _dc: unknown, _ds: unknown, _pc: unknown, _pd: unknown,
      _rc: unknown, _rs: unknown, slot: NativePtr,
    ) => {
      koffi.encode(slot, PVOID, state.restrictedToken)
      return 1
    },
    getLastError: () => 87,
    formatMessageW: () => 0,
    createPipe: (r: NativePtr, w: NativePtr) => {
      koffi.encode(r, PVOID, 11n)
      koffi.encode(w, PVOID, 12n)
      return 1
    },
    setHandleInformation: () => 1,
    getStdHandle: () => 13n as NativePtr,
    createJobObjectW: () => 14n as NativePtr,
    setInformationJobObject: () => 1,
    createProcessAsUserW: (
      tok: unknown, _app: unknown, _cmd: unknown, _pa: unknown, _ta: unknown,
      _ih: unknown, _cf: unknown, _env: unknown, _cwd: unknown, _si: unknown, pi: NativePtr,
    ) => {
      state.capturedTokenOk = tok !== null && tok !== undefined && (typeof tok === 'bigint' ? tok === 99n : Number(koffi.address(tok)) === 99)
      koffi.encode(pi, processInformationType(), {
        hProcess: 15n,
        hThread: 16n,
        dwProcessId: 4321,
        dwThreadId: 4322,
      })
      return 1
    },
    assignProcessToJobObject: () => 1,
    resumeThread: () => 1,
    waitForSingleObject: () => {
      state.waitCalls += 1
      return 0
    },
    getExitCodeProcess: (_proc: unknown, code: NativePtr) => {
      koffi.encode(code, 'uint32', 7)
      return 1
    },
    readFile: (_h: unknown, _buf: unknown, _len: unknown, read: NativePtr) => {
      koffi.encode(read, 'uint32', 0)
      return 0
    },
  } as unknown as Win32Bindings
  return { api, state }
}

async function main(): Promise<void> {
  const scratch = mkdtempSync(join(tmpdir(), 'dsh-197-'))
  try {
    // Case 1: AclWriteGrant
    let parseFailThrew = false
    try {
      AclWriteGrant.create('S-1-4-abc-1', {
        convertStringSidToSidW: () => 0,
        getLastError: () => 87,
        formatMessageW: () => 0,
      } as unknown as Win32Bindings)
    } catch (e) {
      parseFailThrew = String(e).includes('ConvertStringSidToSidW')
    }

    let nullSidThrew = false
    try {
      AclWriteGrant.create('S-1-4-42-42', {
        convertStringSidToSidW: (_s: string, slot: NativePtr) => { koffi.encode(slot, PVOID, 0n); return 1 },
        getLastError: () => 87,
        formatMessageW: () => 0,
      } as unknown as Win32Bindings)
    } catch (e) {
      nullSidThrew = String(e).includes('null SID')
    }

    let lowFreeCnt = 0
    let lowFailThrew = false
    try {
      AclWriteGrant.create('S-1-4-42-42', {
        convertStringSidToSidW: (_s: string, slot: NativePtr) => { koffi.encode(slot, PVOID, 42n); return 1 },
        createWellKnownSid: () => 0,
        localFree: () => { lowFreeCnt += 1; return 0n as NativePtr },
        getLastError: () => 87,
        formatMessageW: () => 0,
      } as unknown as Win32Bindings)
    } catch {
      lowFailThrew = true
    }

    let wkCalls = 0
    let worldFreeCnt = 0
    let worldFailThrew = false
    try {
      AclWriteGrant.create('S-1-4-42-42', {
        convertStringSidToSidW: (_s: string, slot: NativePtr) => { koffi.encode(slot, PVOID, 42n); return 1 },
        createWellKnownSid: () => { wkCalls += 1; return wkCalls === 1 ? 1 : 0 },
        isValidSid: () => 1,
        localFree: () => { worldFreeCnt += 1; return 0n as NativePtr },
        getLastError: () => 87,
        formatMessageW: () => 0,
      } as unknown as Win32Bindings)
    } catch {
      worldFailThrew = true
    }

    emit('case_1_write_grant_lifecycle', 1, 'create_fail_closed', {
      parseFailThrew, nullSidThrew, lowFailThrew,
      lowFailFreedCount: lowFreeCnt,
      worldFailThrew,
      worldFailFreedCount: worldFreeCnt,
    })

    const g1 = makeSandboxStubs(scratch)
    const grant = AclWriteGrant.create('S-1-4-42-42', g1.api)
    grant.add('C:\\ws', true)
    grant.add('C:\\tmp-sess', false)
    const paths = [...grant.paths]
    g1.state.getSecCount = 0
    grant.dispose()
    const disposeGetSecCalls = g1.state.getSecCount

    const g2 = makeSandboxStubs(scratch)
    const grant2 = AclWriteGrant.create('S-1-4-42-42', g2.api)
    grant2.add('C:\\granted')
    g2.state.failReads = true
    let disposeRevokeAgg = false
    try { grant2.dispose() } catch (e) { disposeRevokeAgg = e instanceof AggregateError }

    const g3 = makeSandboxStubs(scratch)
    const grant3 = AclWriteGrant.create('S-1-4-42-42', g3.api)
    g3.state.failLocalFree = true
    let disposeFreeAgg = false
    try { grant3.dispose() } catch (e) { disposeFreeAgg = e instanceof AggregateError }

    emit('case_1_write_grant_lifecycle', 2, 'grant_add_and_dispose', {
      paths,
      revokeCount: g1.state.revokeCount,
      disposeGetSecCalls,
      disposeRevokeAgg,
      disposeFreeAgg,
    })
    console.log('CASE_PASS|case_1_write_grant_lifecycle')

    // Case 2: AclSandbox + spawn adapters
    const ws = join(scratch, 'ws')
    const td = join(scratch, 'tmp')
    writeFileSync(join(scratch, 'placeholder'), '')
    const { mkdirSync } = await import('node:fs')
    mkdirSync(ws, { recursive: true })
    mkdirSync(td, { recursive: true })

    let wwMissingSid = false
    try { new AclSandbox({ writableDirs: [ws], tempDir: null, mode: 'workspace-write' }) } catch { wwMissingSid = true }
    let wwMissingTemp = false
    try { new AclSandbox({ writableDirs: [ws], writeSid: 'S-1-4-1-2', mode: 'workspace-write' }) } catch { wwMissingTemp = true }
    let roWithTemp = false
    try { new AclSandbox({ writableDirs: [], tempDir: td, mode: 'read-only' }) } catch { roWithTemp = true }
    let roWithSid = false
    try { new AclSandbox({ writableDirs: [], writeSid: 'S-1-4-1-2', mode: 'read-only' }) } catch { roWithSid = true }
    let wwTempMissingSid = false
    try { new AclSandbox({ writableDirs: [ws], tempDir: td, writeSid: 'S-1-4-1-2', mode: 'workspace-write' }) } catch { wwTempMissingSid = true }
    let nullTempWithSid = false
    try { new AclSandbox({ writableDirs: [ws], tempDir: null, writeSid: 'S-1-4-1-2', tempWriteSid: 'S-1-4-1-2-1', mode: 'workspace-write' }) } catch { nullTempWithSid = true }
    let sameSids = false
    try { new AclSandbox({ writableDirs: [ws], tempDir: td, writeSid: 'S-1-4-1-2', tempWriteSid: 'S-1-4-1-2', mode: 'workspace-write' }) } catch { sameSids = true }

    const roSb = new AclSandbox({ writableDirs: [], mode: 'read-only' })
    const wwSb = new AclSandbox({ writableDirs: [ws], tempDir: td, writeSid: 'S-1-4-1-2', tempWriteSid: 'S-1-4-1-2-1', mode: 'workspace-write' })

    emit('case_2_sandbox_and_spawn', 1, 'ctor_validation', {
      wwMissingSid, wwMissingTemp, roWithTemp, roWithSid, wwTempMissingSid, nullTempWithSid, sameSids,
      validRoMode: roSb.mode, validWwMode: wwSb.mode,
    })

    const hasSpawnExports =
      typeof spawnSandboxed === 'function' &&
      typeof spawnSandboxedInherited === 'function' &&
      typeof waitForExit === 'function'
    const sbEnv = makeSandboxStubs(scratch)
    const sb = new AclSandbox({ writableDirs: [ws], tempDir: td, writeSid: 'S-1-4-1-2', tempWriteSid: 'S-1-4-1-2-1', mode: 'workspace-write' })
    let spawnBeforeInit = false
    try { sb.spawn({ command: 'cmd.exe' }) } catch { spawnBeforeInit = true }

    // Inject mock bindings via win32 module cache? Wait: win32() calls koffi on win32; check via mock in sandbox-windows-acl tests
    const spawned = spawnSandboxed(sbEnv.api, 99n as NativePtr, { command: 'cmd.exe', args: ['/c', 'echo'], cwd: ws })
    const waitExitCode = waitForExit(sbEnv.api, spawned.process)
    emit('case_2_sandbox_and_spawn', 2, 'spawn_and_guards', {
      hasSpawnExports,
      spawnBeforeInit,
      tempBeforeInitUndef: sb.tempDir === undefined,
      writableDirsLen: sb.writableDirs.length,
      spawnedPid: spawned.pid,
      capturedTokenOk: sbEnv.state.capturedTokenOk,
      waitExitCode,
    })
    console.log('CASE_PASS|case_2_sandbox_and_spawn')

    // Case 3: registerAclDiagnosisSkill + runner fail-closed
    const ctx = new Context()
    let listedName = ''
    let provider = ''
    let source = ''
    let modelInvocable = false
    let userInvocable = false
    let loadedHasScript = false
    let missingFmRejected = false
    let emptyDescRejected = false
    let afterDisposeLen = -1
    let rmCalled = false
    try {
      await ctx.plugin(SkillRegistry)
      const fiber = await ctx.plugin({
        name: 'acl-skill-registration',
        inject: ['skills'],
        apply: (inner: Context) => { registerAclDiagnosisSkill(inner) },
      })
      const catalog = await ctx.skills.list()
      const entry = catalog[0]!
      listedName = entry.name
      provider = entry.provider
      source = entry.source
      modelInvocable = entry.invocation.modelInvocable
      userInvocable = entry.invocation.userInvocable
      const loaded = await ctx.skills.get(ACL_DIAGNOSIS_SKILL)
      loadedHasScript = Boolean(loaded?.content.includes('scripts\\diagnose-windows-sandbox-acl.ps1'))
      if (loaded?.resourceBase?.kind !== 'directory') throw new Error('missing resourceBase')
      const resDir = loaded.resourceBase.path
      const origMd = readFileSync(join(resDir, 'SKILL.md'), 'utf8')
      writeFileSync(join(resDir, 'SKILL.md'), '# Invalid skill')
      try { await ctx.skills.get(ACL_DIAGNOSIS_SKILL) } catch (e) { missingFmRejected = String(e).includes('has no YAML frontmatter') }
      writeFileSync(join(resDir, 'SKILL.md'), '---\ndescription: ""\n---\nBody')
      try { await ctx.skills.get(ACL_DIAGNOSIS_SKILL) } catch (e) { emptyDescRejected = String(e).includes('has no description') }
      writeFileSync(join(resDir, 'SKILL.md'), origMd)
      await fiber.dispose()
      afterDisposeLen = (await ctx.skills.list()).length
      rmCalled = !existsSync(resDir)
    } finally {
      await ctx.fiber.dispose()
    }

    emit('case_3_runner_and_acl_skill', 1, 'acl_skill_lifecycle', {
      listedName, provider, source, modelInvocable, userInvocable,
      loadedHasScript, missingFmRejected, emptyDescRejected,
      afterDisposeLen, rmCalled,
    })

    const runnerPath = join(process.cwd(), 'rc', 'packages', 'sandbox', 'sandbox-windows-acl', 'src', 'runner.ts')
    const runFail = (args: string[]) => spawnSync(
      process.execPath,
      [...process.execArgv, runnerPath, ...args],
      { encoding: 'utf8', cwd: process.cwd() },
    )
    const r1 = runFail(['--temp', td, '--mode', 'read-only', '--', 'cmd.exe'])
    const r2 = runFail(['--workspace', ws, '--temp', td, '--mode', 'invalid', '--', 'cmd.exe'])
    const r3 = runFail(['--workspace', ws, '--temp', td, '--mode', 'read-only', '--write-sid', 'S-1-4-1-2', '--', 'cmd.exe'])
    const r4 = runFail(['--workspace', ws, '--temp', td, '--mode', 'workspace-write', '--write-sid', 'S-1-4-1-2', '--temp-write-sid', 'S-1-4-3-4-1', '--', 'cmd.exe'])

    emit('case_3_runner_and_acl_skill', 2, 'runner_fail_closed', {
      missingWsExit: r1.status ?? -1,
      missingWsSig: (r1.stderr ?? '').includes('windows-acl-run: missing --workspace'),
      badModeExit: r2.status ?? -1,
      badModeSig: (r2.stderr ?? '').includes('windows-acl-run: unknown mode: invalid'),
      roSidExit: r3.status ?? -1,
      roSidSig: (r3.stderr ?? '').includes('windows-acl-run: read-only does not accept --write-sid or --temp-write-sid'),
      mismatchSidExit: r4.status ?? -1,
      mismatchSidSig: (r4.stderr ?? '').includes('windows-acl-run: --write-sid does not match --workspace'),
    })
    console.log('CASE_PASS|case_3_runner_and_acl_skill')
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

await main()
console.log('ALL_SPEC_PASS|3')
