// Behavioral trace probe for PLAN-168 (`@deepseek-ai/dsh-pwsh-sandbox`).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import SandboxPwshExecutor from '@deepseek-ai/dsh-pwsh-sandbox'
import {
  classifyDenial,
  classifyRunnerFailure,
  isRunnerSpawnFailure,
  matchesSignature,
} from './rc/packages/shell/pwsh-sandbox/src/helpers.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeReader(text: string, lossy = false) {
  return {
    readFrom() {
      return { text, lossy, nextOffset: text.length }
    },
  }
}

function makeHandle(exitCode: number | null, signal: string | null, stdout: string, stderr: string) {
  let resolveDone!: (v: { exitCode: number | null; signal: string | null }) => void
  const done = new Promise<{ exitCode: number | null; signal: string | null }>((res) => {
    resolveDone = res
  })
  return {
    handle: {
      collected: {
        stdout: makeReader(stdout),
        stderr: makeReader(stderr),
      },
      done,
      terminate() {},
    },
    finish() {
      resolveDone({ exitCode, signal })
    },
  }
}

function makeRejectingHandle(err: unknown) {
  let rejectDone!: (e: unknown) => void
  const done = new Promise<{ exitCode: number | null; signal: string | null }>((_res, rej) => {
    rejectDone = rej
  })
  return {
    handle: {
      collected: {
        stdout: makeReader(''),
        stderr: makeReader(''),
      },
      done,
      terminate() {},
    },
    reject() {
      rejectDone(err)
    },
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_helpers_classification'
  const tmp = mkdtempSync(join(tmpdir(), 'dsh-168-probe-'))
  const filePath = join(tmp, 'not-a-dir')
  const missingPath = join(tmp, 'missing-dir')
  writeFileSync(filePath, 'x')
  try {
    const enoentExact = Object.assign(new Error('missing'), { code: 'ENOENT', syscall: 'spawn /opt/runner' })
    const eaccesPath = Object.assign(new Error('denied'), { code: 'EACCES', path: '/opt/runner', syscall: 'spawn' })
    const wrongPath = Object.assign(new Error('wrong'), { code: 'ENOENT', path: '/opt/other', syscall: 'spawn /opt/runner' })
    const wrongCode = Object.assign(new Error('perm'), { code: 'EPERM', path: '/opt/runner', syscall: 'spawn /opt/runner' })

    const rules = [
      {
        allowedExitCodes: [1, 127],
        informationalLines: ['INFO: starting runner'],
        fatalSignatures: ['  ', 'runner init failed'],
      },
    ]

    const rfHit = classifyRunnerFailure(1, 'INFO: starting runner\nFatal: Runner Init Failed now\n', rules)
    const rfInfoOnly = classifyRunnerFailure(1, 'info: starting runner\n', rules)
    const rfWrongCode = classifyRunnerFailure(2, 'runner init failed', rules)
    const rfZero = classifyRunnerFailure(0, 'runner init failed', rules)
    const rfNull = classifyRunnerFailure(null, 'runner init failed', rules)

    emit(cid, 1, 'spawn_failure_checks', {
      enoentExact: isRunnerSpawnFailure(enoentExact, '/opt/runner', tmp),
      eaccesPath: isRunnerSpawnFailure(eaccesPath, '/opt/runner', tmp),
      wrongPath: isRunnerSpawnFailure(wrongPath, '/opt/runner', tmp),
      wrongCode: isRunnerSpawnFailure(wrongCode, '/opt/runner', tmp),
      undefRunner: isRunnerSpawnFailure(enoentExact, undefined, tmp),
      missingWorkdir: isRunnerSpawnFailure(enoentExact, '/opt/runner', missingPath),
      fileWorkdir: isRunnerSpawnFailure(enoentExact, '/opt/runner', filePath),
    })

    emit(cid, 2, 'signature_and_runner_rules', {
      rfHitDetail: rfHit?.detail ?? null,
      rfInfoOnly: rfInfoOnly === undefined,
      rfWrongCode: rfWrongCode === undefined,
      rfZero: rfZero === undefined,
      rfNull: rfNull === undefined,
      matchHit: matchesSignature(1, 'Access Is Denied', ['access is denied']),
      matchZero: matchesSignature(0, 'Access Is Denied', ['access is denied']),
      matchNull: matchesSignature(null, 'Access Is Denied', ['access is denied']),
      denialHit: classifyDenial({ exitCode: 1, stderr: { text: 'Sandbox BLOCKED write' } } as never, ['blocked write']),
    })
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_resolve_and_foreground_modes'
  const tmp = mkdtempSync(join(tmpdir(), 'dsh-168-fg-'))
  try {
    let confineCalls = 0
    const spawnedArgvs: string[][] = []
    let nextMode: 'ok' | 'deny' | 'runner_fail' | 'runner_spawn_err' = 'ok'

    const ctx = new Context()
    ctx.provide('sandboxPolicy', {
      defaultMode: 'workspace-write',
      resolve: () => ({ mode: 'workspace-write', workspaceRoot: tmp }),
    })
    ctx.provide('sandbox', {
      async confine(argv: string[]) {
        confineCalls += 1
        return {
          argv: ['/opt/runner', ...argv],
          enforcement: 'acl',
          denialSignatures: ['access denied'],
          runnerFailureRules: [{ fatalSignatures: ['runner crashed'] }],
        }
      },
    })
    ctx.provide('subprocess', {
      spawn(s: { argv: string[] }) {
        spawnedArgvs.push([...s.argv])
        if (nextMode === 'runner_spawn_err') {
          const e = Object.assign(new Error('runner enoent'), { code: 'ENOENT', path: '/opt/runner', syscall: 'spawn' })
          const h = makeRejectingHandle(e)
          queueMicrotask(() => h.reject())
          return h.handle
        }
        const h = nextMode === 'ok'
          ? makeHandle(0, null, 'hello', '')
          : nextMode === 'deny'
            ? makeHandle(1, null, '', 'Access Denied')
            : makeHandle(1, null, '', 'info\nRunner Crashed!')
        queueMicrotask(() => h.finish())
        return h.handle
      },
    })

    const exec = new SandboxPwshExecutor(ctx, SandboxPwshExecutor.Config({}))
    const fallbackSpec = exec.resolve({ command: 'echo hi', workdir: tmp })

    // 1) danger-full-access bypasses confine
    nextMode = 'ok'
    const faSpec = exec.resolve({ command: 'echo fa', workdir: tmp, sandboxPolicy: { mode: 'danger-full-access' } })
    const faEx = await exec.execute(faSpec)
    const faP1 = faEx.result()
    const faP2 = faEx.result()
    const faRes = await faP1

    emit(cid, 1, 'resolve_and_full_access', {
      sandboxMode: exec.sandboxMode,
      inject: SandboxPwshExecutor.inject,
      fallbackMode: fallbackSpec.sandboxPolicy?.mode ?? null,
      faSandbox: faRes.sandbox,
      faMemoized: faP1 === faP2,
      faConfineCalls: confineCalls,
    })

    // 2) confined ok, denied, runner failure, and runner spawn error
    nextMode = 'ok'
    const okEx = await exec.execute(exec.resolve({ command: 'echo c', workdir: tmp }))
    const okRes = await okEx.result()

    nextMode = 'deny'
    const denyEx = await exec.execute(exec.resolve({ command: 'echo d', workdir: tmp }))
    const denyRes = await denyEx.result()

    nextMode = 'runner_fail'
    const rfEx = await exec.execute(exec.resolve({ command: 'echo rf', workdir: tmp }))
    let rfErrCode: string | null = null
    let rfErrHasDetail = false
    try {
      await rfEx.result()
    } catch (err) {
      rfErrCode = (err as { code?: string }).code ?? null
      rfErrHasDetail = err instanceof Error && err.message.includes('Runner Crashed!')
    }

    nextMode = 'runner_spawn_err'
    const rsEx = await exec.execute(exec.resolve({ command: 'echo rs', workdir: tmp }))
    let rsErrCode: string | null = null
    try {
      await rsEx.result()
    } catch (err) {
      rsErrCode = (err as { code?: string }).code ?? null
    }

    emit(cid, 2, 'confined_foreground_outcomes', {
      confineCalls,
      okSandbox: okRes.sandbox,
      denySandbox: denyRes.sandbox,
      rfErrCode,
      rfErrHasDetail,
      rsErrCode,
      firstArgvIsRunner: spawnedArgvs[1]?.[0] === '/opt/runner',
    })
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_background_facts_and_abort'
  const tmp = mkdtempSync(join(tmpdir(), 'dsh-168-bg-'))
  try {
    let nextKind: 'denied' | 'runner_fail' | 'spawn_err' = 'denied'
    const ctx = new Context()
    ctx.provide('sandboxPolicy', {
      defaultMode: 'read-only',
      resolve: () => ({ mode: 'read-only', workspaceRoot: tmp }),
    })
    ctx.provide('sandbox', {
      async confine(argv: string[]) {
        return {
          argv: ['/opt/runner', ...argv],
          enforcement: 'acl',
          denialSignatures: ['denied'],
          runnerFailureRules: [{ fatalSignatures: ['fatal runner'] }],
        }
      },
    })
    ctx.provide('subprocess', {
      spawn() {
        if (nextKind === 'spawn_err') {
          const e = Object.assign(new Error('missing runner'), { code: 'ENOENT', path: '/opt/runner', syscall: 'spawn' })
          const h = makeRejectingHandle(e)
          queueMicrotask(() => h.reject())
          return h.handle
        }
        const h = nextKind === 'denied'
          ? makeHandle(1, null, '', 'operation denied')
          : makeHandle(1, null, '', 'denied and fatal runner')
        queueMicrotask(() => h.finish())
        return h.handle
      },
    })

    const exec = new SandboxPwshExecutor(ctx, SandboxPwshExecutor.Config({}))

    nextKind = 'denied'
    const pDeny = await exec.execute(exec.resolve({ command: 'bg1', workdir: tmp, onExpiry: 'none' }))
    await pDeny.done

    nextKind = 'runner_fail'
    const pRf = await exec.execute(exec.resolve({ command: 'bg2', workdir: tmp, onExpiry: 'none' }))
    await pRf.done

    emit(cid, 1, 'background_process_facts', {
      denyFacts: pDeny.sandbox,
      denyHasRunnerFailedKey: pDeny.sandbox !== undefined && 'runnerFailed' in pDeny.sandbox,
      rfFacts: pRf.sandbox,
    })

    // Provider rejection stamped as runnerFailed; upstream abort outranks runner spawn failure in result()
    nextKind = 'spawn_err'
    const pSe = await exec.execute(exec.resolve({ command: 'bg3', workdir: tmp, onExpiry: 'none' }))
    await pSe.done

    const ac = new AbortController()
    nextKind = 'spawn_err'
    const pAb = await exec.execute(exec.resolve({ command: 'bg4', workdir: tmp, signal: ac.signal }))
    ac.abort(new Error('caller cancelled'))
    let abortMsg: string | null = null
    try {
      await pAb.result()
    } catch (err) {
      abortMsg = err instanceof Error ? err.message : String(err)
    }

    emit(cid, 2, 'provider_reject_and_abort_precedence', {
      seFacts: pSe.sandbox,
      abortMsg,
    })
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
