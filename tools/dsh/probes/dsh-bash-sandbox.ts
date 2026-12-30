// Behavioral trace probe for PLAN-186 (`@deepseek-ai/dsh-bash-sandbox`).
import { Context } from '@deepseek-ai/cordis'
import { LocalBashExecutor } from '@deepseek-ai/dsh-bash-local'
import { ShellExecutor } from '@deepseek-ai/dsh-shell'
import { SandboxUnavailableError } from '@deepseek-ai/dsh-sandbox'
import { SandboxBashExecutor } from './rc/packages/shell/bash-sandbox/src/index.ts'
import { classifyDenial } from './rc/packages/shell/bash-sandbox/src/helpers.ts'

function emit(caseId: string, step: number, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, op: caseId, step, ...fields })}`)
}

function makeCfg(cwd = '/ws') {
  const vol = (v: unknown) => {
    let cur = v
    return { get: () => cur, set: (n: unknown) => { cur = n } }
  }
  return {
    cwd: vol(cwd),
    timeoutMs: vol(5000),
    maxTimeoutMs: vol(10000),
    maxOutputBytes: vol(4096),
    maxSpillBytes: vol(65536),
    graceMs: vol(200),
  }
}

function makeReader(text: string) {
  return { readFrom: () => ({ text, lossy: false, nextOffset: text.length }) }
}

function makePolicySvc(defaultMode: string, root = '/ws') {
  return {
    defaultMode,
    resolve: () => ({ mode: defaultMode, workspaceRoot: root, allowNetwork: false, writableRoots: [root] }),
  }
}

function case1HelpersAndIdentity(): void {
  const cid = 'case_1_helpers_and_identity'
  const hit = classifyDenial({ exitCode: 1, stderr: { text: 'Operation not permitted' } } as never, ['operation not permitted'])
  const miss = classifyDenial({ exitCode: 0, stderr: { text: 'Operation not permitted' } } as never, ['operation not permitted'])
  const ctx = new Context()
  ctx.provide('sandboxPolicy', makePolicySvc('workspace-write') as never)
  const sb = new SandboxBashExecutor(ctx, makeCfg() as never)
  emit(cid, 1, {
    hit,
    miss,
    inject: SandboxBashExecutor.inject,
    sandboxMode: sb.sandboxMode,
    inheritsLocal: sb instanceof LocalBashExecutor,
    inheritsShell: sb instanceof ShellExecutor,
    inheritsSelf: sb instanceof SandboxBashExecutor,
  })

  const sp1 = sb.resolve({ command: 'echo hi' })
  const explicitPolicy = { mode: 'read-only' as const, workspaceRoot: '/other', allowNetwork: false, writableRoots: [] }
  const sp2 = sb.resolve({ command: 'echo hi', sandboxPolicy: explicitPolicy })
  emit(cid, 2, {
    defaultPolicyMode: sp1.sandboxPolicy?.mode,
    defaultPolicyRoot: sp1.sandboxPolicy?.workspaceRoot,
    explicitPolicyMode: sp2.sandboxPolicy?.mode,
    explicitPolicyRoot: sp2.sandboxPolicy?.workspaceRoot,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2FullAccessAndConfined(): Promise<void> {
  const cid = 'case_2_full_access_and_confined'
  let lastArgv: readonly string[] = []
  const makeSub = (exitCode: number, stderrText: string) => ({
    spawn(sp: { argv: readonly string[] }) {
      lastArgv = sp.argv
      return {
        collected: { stdout: makeReader('ok'), stderr: makeReader(stderrText) },
        done: Promise.resolve({ exitCode, signal: null }),
        terminate() {},
      }
    },
  })

  const ctx1 = new Context()
  ctx1.provide('subprocess', makeSub(0, '') as never)
  ctx1.provide('sandboxPolicy', makePolicySvc('danger-full-access') as never)
  let confineCalls = 0
  ctx1.provide('sandbox', {
    confine: () => { confineCalls++; return Promise.reject(new Error('should not confine')) },
  } as never)
  const sb1 = new SandboxBashExecutor(ctx1, makeCfg() as never)
  const ex1 = await sb1.execute(sb1.resolve({ command: 'echo full', onExpiry: 'none' }))
  const r1a = ex1.result()
  const r1b = ex1.result()
  const res1 = await r1a
  emit(cid, 1, {
    confineCalls,
    argv: lastArgv,
    memoized: r1a === r1b,
    sandbox: res1.sandbox,
    stdoutText: res1.stdout.text,
  })

  const ctx2 = new Context()
  ctx2.provide('subprocess', makeSub(1, 'sandbox: Read-only file system') as never)
  ctx2.provide('sandboxPolicy', makePolicySvc('read-only') as never)
  ctx2.provide('sandbox', {
    confine: (argv: readonly string[]) => Promise.resolve({
      argv: ['/usr/bin/bwrap', '--', ...argv],
      enforcement: 'full',
      denialSignatures: ['read-only file system'],
      runnerFailureRules: [],
    }),
  } as never)
  const sb2 = new SandboxBashExecutor(ctx2, makeCfg() as never)
  const ex2 = await sb2.execute(sb2.resolve({ command: 'touch /x', onExpiry: 'none' }))
  const res2 = await ex2.result()
  emit(cid, 2, {
    argv: lastArgv,
    sandbox: res2.sandbox,
    procSandbox: ex2.sandbox,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3RunnerFailureAndAbort(): Promise<void> {
  const cid = 'case_3_runner_failure_and_abort'
  const ctx1 = new Context()
  ctx1.provide('subprocess', {
    spawn() {
      return {
        collected: { stdout: makeReader(''), stderr: makeReader('bwrap: setting up uid map: Permission denied') },
        done: Promise.resolve({ exitCode: 1, signal: null }),
        terminate() {},
      }
    },
  } as never)
  ctx1.provide('sandboxPolicy', makePolicySvc('workspace-write') as never)
  ctx1.provide('sandbox', {
    confine: (argv: readonly string[]) => Promise.resolve({
      argv: ['/usr/bin/bwrap', '--', ...argv],
      enforcement: 'full',
      denialSignatures: ['permission denied'],
      runnerFailureRules: [{ fatalSignatures: ['bwrap: setting up uid map:'] }],
    }),
  } as never)
  const sb1 = new SandboxBashExecutor(ctx1, makeCfg() as never)
  const ex1 = await sb1.execute(sb1.resolve({ command: 'ls', onExpiry: 'none' }))
  let fgErrCode = ''
  let fgErrIsClass = false
  try {
    await ex1.result()
  } catch (err) {
    fgErrIsClass = err instanceof SandboxUnavailableError
    fgErrCode = err instanceof SandboxUnavailableError ? err.code : String(err)
  }
  await ex1.done
  emit(cid, 1, {
    fgErrIsClass,
    fgErrCode,
    bgSandbox: ex1.sandbox,
  })

  const ctx2 = new Context()
  ctx2.provide('subprocess', {
    spawn() {
      const e = Object.assign(new Error("spawn /usr/bin/bwrap ENOENT"), { code: 'ENOENT' })
      throw e
    },
  } as never)
  ctx2.provide('sandboxPolicy', makePolicySvc('workspace-write') as never)
  ctx2.provide('sandbox', {
    confine: (argv: readonly string[]) => Promise.resolve({
      argv: ['/usr/bin/bwrap', '--', ...argv],
      enforcement: 'full',
      denialSignatures: [],
      runnerFailureRules: [],
    }),
  } as never)
  const sb2 = new SandboxBashExecutor(ctx2, makeCfg() as never)
  const ex2 = await sb2.execute(sb2.resolve({ command: 'ls', onExpiry: 'none' }))
  let spawnErrCode = ''
  let spawnIsClass = false
  try {
    await ex2.result()
  } catch (err) {
    spawnIsClass = err instanceof SandboxUnavailableError
    spawnErrCode = err instanceof SandboxUnavailableError ? err.code : String(err)
  }
  await ex2.done
  emit(cid, 2, {
    spawnIsClass,
    spawnErrCode,
    bgRunnerFailed: ex2.sandbox?.runnerFailed,
    bgDenied: ex2.sandbox?.denied,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  case1HelpersAndIdentity()
  await case2FullAccessAndConfined()
  await case3RunnerFailureAndAbort()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
