import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { HarnessError } from '@deepseek-ai/dsh-error'
import {
  ESCALATION_TARGETS,
  SANDBOX_ESCALATION_ERROR_CODES,
  SANDBOX_PREPARATION_ERROR_CODES,
  SANDBOX_UNAVAILABLE,
  SandboxEscalationError,
  SandboxPreparationError,
  SandboxProvider,
  SandboxUnavailableError,
  WIDER_MODES,
  approveEscalation,
  canonicalPath,
  classifyRunnerFailure,
  escalationHintMarker,
  isRunnerSpawnFailure,
  matchesSignature,
  sandboxDenialMarker,
  sandboxPermissionsDescription,
  validateEscalationArgs,
  workspaceWritableRoots,
  writableRoots,
} from '@deepseek-ai/dsh-sandbox'
import type { ConfinedArgv, EscalationApprover, EscalationOutcome, SandboxPolicy } from '@deepseek-ai/dsh-sandbox'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_vocabulary_and_provider'
  const u1 = new SandboxUnavailableError('workspace-write')
  const u2 = new SandboxUnavailableError('read-only', 'landlock-run: denied')
  const cause = new Error('SetNamedSecurityInfoW failed (Win32 5)')
  const p1 = new SandboxPreparationError('cannot grant', 'SANDBOX_PREPARATION_FAILED', { cause })
  trace(c, 1, 'errors', {
    unavailableCode: SANDBOX_UNAVAILABLE,
    prepCodes: [...SANDBOX_PREPARATION_ERROR_CODES],
    u1: { name: u1.name, code: u1.code, message: u1.message, isHarness: u1 instanceof HarnessError },
    u2: { name: u2.name, code: u2.code, message: u2.message },
    p1: {
      name: p1.name,
      code: p1.code,
      message: p1.message,
      causeMsg: (p1.cause as Error).message,
      isHarness: p1 instanceof HarnessError,
    },
  })

  class FakeSandboxProvider extends SandboxProvider {
    constructor(c0: Context) { super(c0) }
    async confine(argv: readonly string[], policy: SandboxPolicy): Promise<ConfinedArgv> {
      return {
        argv: ['fake-runner', policy.mode, '--', ...argv],
        enforcement: 'full',
        denialSignatures: ['permission denied'],
        runnerFailureRules: [{ allowedExitCodes: [125], fatalSignatures: ['fake-runner: '] }],
      }
    }
  }
  const ctx = new Context()
  const pf = ctx.plugin(FakeSandboxProvider)
  await pf.await()
  const confined = await ctx.sandbox.confine(['echo', 'hi'], { mode: 'read-only', workspaceRoot: '/ws' })
  trace(c, 2, 'provider', {
    hasService: ctx.get('sandbox') !== undefined,
    argv: confined.argv,
    enforcement: confined.enforcement,
    denialSignatures: [...confined.denialSignatures],
    rulesLen: confined.runnerFailureRules.length,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_ladder_markers_and_validate'
  trace(c, 1, 'ladder_and_markers', {
    escalationCodes: [...SANDBOX_ESCALATION_ERROR_CODES],
    widerModes: WIDER_MODES,
    targets: [...ESCALATION_TARGETS],
    denialRo: sandboxDenialMarker('read-only'),
    denialWw: sandboxDenialMarker('workspace-write'),
    hintCmd: escalationHintMarker('command'),
    hintOp: escalationHintMarker('operation'),
    descCmd: sandboxPermissionsDescription('command'),
    descOp: sandboxPermissionsDescription('operation'),
  })

  const checks: Array<[string | undefined, string | undefined]> = [
    [undefined, undefined],
    ['workspace-write', 'because needed'],
    ['workspace-write', undefined],
    [undefined, 'orphan'],
    ['workspace-write', '   '],
  ]
  const results = checks.map(([perm, just]) => {
    try {
      validateEscalationArgs(perm, just)
      return { ok: true, name: '', code: '', message: '' }
    } catch (err) {
      if (err instanceof SandboxEscalationError) {
        return { ok: false, name: err.name, code: err.code, message: err.message }
      }
      return { ok: false, name: 'other', code: '', message: String(err) }
    }
  })
  trace(c, 2, 'validate_args', { results })
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_approve_escalation_matrix'
  const baseReq = {
    requestedMode: 'workspace-write',
    justification: 'need write access',
    effectiveMode: 'read-only' as const,
    subject: 'command',
  }
  const seen: Array<{ reason: string; hasSignal: boolean; displayReason: Record<string, string> }> = []
  const mkApprover = (outcome: EscalationOutcome): EscalationApprover => ({
    async request(r) {
      seen.push({
        reason: r.reason,
        hasSignal: 'signal' in r,
        displayReason: r.displayReason as Record<string, string>,
      })
      return outcome
    },
  })
  const granted = await approveEscalation(baseReq, {
    approver: mkApprover('allowed-once'),
    agent: {},
    callId: 'c1',
    toolName: 'bash',
  })
  const repCountBefore = seen.length
  const repWw = await approveEscalation(
    { ...baseReq, requestedMode: 'workspace-write', effectiveMode: 'workspace-write' },
    { approver: undefined, agent: undefined, callId: 'c2', toolName: 'bash' },
  )
  const repDf = await approveEscalation(
    { ...baseReq, requestedMode: 'danger-full-access', effectiveMode: 'danger-full-access' },
    { approver: undefined, agent: undefined, callId: 'c3', toolName: 'bash' },
  )
  trace(c, 1, 'grant_and_repeat', {
    granted,
    seenReason: seen[0].reason,
    seenHasSignal: seen[0].hasSignal,
    displayReason: seen[0].displayReason,
    repWw,
    repDf,
    repAsked: seen.length - repCountBefore,
  })

  const captureErr = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
      return { name: 'NONE', code: '', message: '' }
    } catch (err) {
      const e = err as { name?: string; code?: string; message?: string }
      return { name: e.name ?? '', code: e.code ?? '', message: e.message ?? String(err) }
    }
  }
  const ac = new AbortController()
  const abortReason = new Error('caller stopped')
  ac.abort(abortReason)

  const narrower = await captureErr(() => approveEscalation(
    { ...baseReq, requestedMode: 'read-only', effectiveMode: 'workspace-write' },
    { approver: mkApprover('allowed-once'), agent: {}, callId: 'c4', toolName: 'bash' },
  ))
  const unknownTarget = await captureErr(() => approveEscalation(
    { ...baseReq, requestedMode: 'unknown-mode' },
    { approver: mkApprover('allowed-once'), agent: {}, callId: 'c5', toolName: 'bash' },
  ))
  const noApprover = await captureErr(() => approveEscalation(
    baseReq,
    { approver: undefined, agent: {}, callId: 'c6', toolName: 'bash' },
  ))
  const noAgent = await captureErr(() => approveEscalation(
    baseReq,
    { approver: mkApprover('allowed-once'), agent: undefined, callId: 'c7', toolName: 'bash' },
  ))
  const rejected = await captureErr(() => approveEscalation(
    { ...baseReq, subject: 'operation' },
    { approver: mkApprover('rejected'), agent: {}, callId: 'c8', toolName: 'fs' },
  ))
  const cancelledNoSig = await captureErr(() => approveEscalation(
    baseReq,
    { approver: mkApprover('cancelled'), agent: {}, callId: 'c9', toolName: 'bash' },
  ))
  const cancelledAborted = await captureErr(() => approveEscalation(
    baseReq,
    { approver: mkApprover('cancelled'), agent: {}, callId: 'c10', toolName: 'bash', signal: ac.signal },
  ))
  const unavailable = await captureErr(() => approveEscalation(
    baseReq,
    { approver: mkApprover('unavailable'), agent: {}, callId: 'c11', toolName: 'bash' },
  ))
  const bogus = await captureErr(() => approveEscalation(
    baseReq,
    { approver: mkApprover('bogus' as never), agent: {}, callId: 'c12', toolName: 'bash' },
  ))
  trace(c, 2, 'denials_and_abort', {
    narrower,
    unknownTarget,
    noApprover,
    noAgent,
    rejected,
    cancelledNoSig,
    cancelledAbortedSameErr: cancelledAborted.message === 'caller stopped',
    unavailable,
    bogusHasMsg: bogus.message.length > 0,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_diagnostics_and_roots'
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'dsh-sb-probe-')))
  const alias = join(root, 'ws', 'alias')
  try {
    const ws = join(root, 'ws')
    const extra = join(root, 'extra')
    const file = join(root, 'file.txt')
    const missing = join(root, 'missing')
    mkdirSync(ws)
    mkdirSync(extra)
    writeFileSync(file, 'x')
    symlinkSync(extra, alias, process.platform === 'win32' ? 'junction' : 'dir')

    const runner = 'landlock-run'
    const errOf = (code: unknown, syscall: unknown, path?: unknown) => {
      const o: Record<string, unknown> = { code, syscall }
      if (path !== undefined) o.path = path
      return o
    }
    const notice = 'landlock-run: partial enforcement (older Landlock ABI)'
    const fatal = 'landlock-run: ruleset creation failed'
    const rules = [{ allowedExitCodes: [125], fatalSignatures: ['', ' ', 'landlock-run: '], informationalLines: [notice] }]
    trace(c, 1, 'diagnostics', {
      spEacces: isRunnerSpawnFailure(errOf('EACCES', `spawn ${runner}`, runner), runner, ws),
      spEnoent: isRunnerSpawnFailure(errOf('ENOENT', `spawn ${runner}`, runner), runner, ws),
      spEnoexec: isRunnerSpawnFailure(errOf('ENOEXEC', `spawn ${runner}`, runner), runner, ws),
      spMissingCwd: isRunnerSpawnFailure(errOf('ENOENT', `spawn ${runner}`, runner), runner, missing),
      spFileCwd: isRunnerSpawnFailure(errOf('ENOENT', `spawn ${runner}`, runner), runner, file),
      spNoPathExact: isRunnerSpawnFailure(errOf('ENOENT', `spawn ${runner}`), runner, ws),
      spNoPathBare: isRunnerSpawnFailure(errOf('ENOENT', 'spawn'), runner, ws),
      spMismatch: isRunnerSpawnFailure(errOf('ENOENT', 'spawn', 'other'), runner, ws),
      spNull: isRunnerSpawnFailure(null, runner, ws),
      spNoRunner: isRunnerSpawnFailure(errOf('ENOENT', 'spawn', runner), undefined, ws),
      clsNoticeOnly: classifyRunnerFailure(125, notice, rules) ?? null,
      clsWrongCode: classifyRunnerFailure(1, fatal, rules) ?? null,
      clsFatal: classifyRunnerFailure(125, `${notice}\r\nchild\r\n${fatal}`, rules) ?? null,
      clsClean: classifyRunnerFailure(0, fatal, rules) ?? null,
      clsSignal: classifyRunnerFailure(null, fatal, rules) ?? null,
      clsUngated: classifyRunnerFailure(1, 'RUNNER FAILED: x', [{ fatalSignatures: ['runner failed'] }]) ?? null,
      sigHit: matchesSignature(1, 'PERMISSION DENIED', ['permission denied']),
      sigClean: matchesSignature(0, 'permission denied', ['permission denied']),
      sigSignal: matchesSignature(null, 'permission denied', ['permission denied']),
      sigMiss: matchesSignature(1, 'ok', ['permission denied']),
    })

    const canonMap = (p: string): string => {
      if (p === ws) return '<WS>'
      if (p === extra) return '<EXTRA>'
      if (p === canonicalPath('/tmp')) return '<TMP>'
      if (p === realpathSync.native(tmpdir())) return '<TMPDIR>'
      return p
    }
    const roWs = workspaceWritableRoots({ mode: 'read-only', workspaceRoot: ws, additionalWritableRoots: [extra] })
    const wwWs = workspaceWritableRoots({ mode: 'workspace-write', workspaceRoot: ws, additionalWritableRoots: [extra, extra] }).map(canonMap)
    const roWr = writableRoots({ mode: 'read-only', workspaceRoot: ws, additionalWritableRoots: [extra] })
    const wwWr = writableRoots({ mode: 'workspace-write', workspaceRoot: ws, additionalWritableRoots: [extra] })
    const captureRootErr = (arr: string[]) => {
      try {
        workspaceWritableRoots({ mode: 'workspace-write', workspaceRoot: ws, additionalWritableRoots: arr })
        return { code: '', hasPhysicalHint: false, hasCannotRead: false, hasExpectedDir: false }
      } catch (err) {
        const e = err as { code?: string; message?: string }
        const m = e.message ?? ''
        return {
          code: e.code ?? '',
          hasPhysicalHint: m.includes('use the physical directory path'),
          hasCannotRead: m.includes('cannot read the directory'),
          hasExpectedDir: m.includes('expected an existing directory'),
        }
      }
    }
    trace(c, 2, 'roots', {
      canonMissing: canonicalPath('/does/not/exist/sb-xyz'),
      canonWsIsWs: canonicalPath(ws) === ws,
      roWsLen: roWs.length,
      roWrLen: roWr.length,
      wwWs,
      wwWrHasWs: wwWr.includes(ws),
      wwWrHasExtra: wwWr.includes(extra),
      wwWrHasTmp: wwWr.includes(canonicalPath('/tmp')),
      wwWrHasTmpdir: wwWr.includes(realpathSync.native(tmpdir())),
      wwWrDedup: new Set(wwWr).size === wwWr.length,
      errFile: captureRootErr([file]),
      errMissing: captureRootErr([missing]),
      errSymlink: captureRootErr([alias]),
    })
  } finally {
    try { unlinkSync(alias) } catch {}
    rmSync(root, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${c}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
