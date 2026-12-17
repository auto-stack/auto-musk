import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include, { type PatchOptions } from '@deepseek-ai/cordis-plugin-include'
import {
  exitOnStdinEnd,
  internals,
  parseCmdline,
  provideCmdline,
  type AppReady,
} from '@deepseek-ai/dsh-cmdline'

const _require = createRequire(new URL('./rc/packages/boot/cmdline/package.json', import.meta.url))
const { Command } = _require('commander') as {
  Command: new () => {
    name(n?: string): any
    option(flags: string, desc?: string): any
    command(n: string): any
    action(fn: () => void): any
    opts<T = Record<string, unknown>>(): T
    exitOverride(): any
    configureOutput(cfg: { writeOut?: (t: string) => void; writeErr?: (t: string) => void }): any
    error(msg: string): never
    parse(argv: readonly string[], opts?: { from?: string }): any
  }
}

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

class TestStdin extends EventEmitter {
  readableEnded = false

  end(): void {
    this.readableEnded = true
    this.emit('end')
  }
}

const readyApp: AppReady = {
  onReady(listener) {
    listener()
    return () => {}
  },
}

function controlledAppReady(): { service: AppReady; commit(): void } {
  const listeners = new Set<() => void>()
  return {
    service: {
      onReady(listener) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    },
    commit() {
      for (const listener of [...listeners]) listener()
      listeners.clear()
    },
  }
}

function demoCommand() {
  return new Command().name('demo').exitOverride().option('--port <port>', 'listen port')
}

const resolveDemo = (program: InstanceType<typeof Command>): { port?: number } => {
  const port = program.opts<{ port?: string }>().port
  if (port === undefined) return {}
  if (!/^\d+$/.test(port)) program.error(`error: --port must be a number, got ${JSON.stringify(port)}`)
  return { port: Number(port) }
}

const expression = (source: string): unknown => ({ __jsExpr: source })

interface BootResult {
  started?: Record<string, unknown>
  startedObj?: Record<string, unknown>
  exits: number[]
  out: string
  ctx: Context
  dispose: () => Promise<void>
}

async function bootFixture(
  args: string[],
  options: { withObjReader?: boolean; withoutProvider?: boolean } = {},
): Promise<BootResult> {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-cmdline-probe-'))
  const observed: { started?: Record<string, unknown>; startedObj?: Record<string, unknown>; exits: number[]; out: string } = {
    exits: [],
    out: '',
  }
  try {
    writeFileSync(
      join(dir, 'reader.mjs'),
      `export const name = 'reader'\nexport const inject = ['demoStartup']\nexport function apply(ctx, config) { globalThis.__cmdlineProbeObs.started = config }\n`,
    )
    writeFileSync(
      join(dir, 'reader-obj.mjs'),
      `export const name = 'reader-obj'\nexport const inject = { demoStartup: { required: true } }\nexport function apply(ctx, config) { globalThis.__cmdlineProbeObs.startedObj = config }\n`,
    )
    writeFileSync(
      join(dir, 'startup.mjs'),
      `export const name = 'demo-startup'\nexport const inject = ['cmdlineArgs']\nexport function apply(ctx) { return globalThis.__cmdlineProbeProvide(ctx) }\n`,
    )
    writeFileSync(join(dir, 'cordis.yml'), '[]\n')
    const observing = { write: (chunk: string) => { observed.out += chunk; return true } }
    internals.stdout = observing
    internals.stderr = observing
    const globals = globalThis as unknown as {
      __cmdlineProbeObs: typeof observed
      __cmdlineProbeProvide: (ctx: Context) => void
    }
    globals.__cmdlineProbeObs = observed
    globals.__cmdlineProbeProvide = (ctx: Context) => {
      const program = demoCommand()
      program.action(() => { ctx.provide('demoStartup', resolveDemo(program)) })
      parseCmdline(ctx, program)
    }

    const composition: PatchOptions[] = [{
      insert: [
        ...(options.withoutProvider === true
          ? []
          : [{ id: 'demo-startup', name: pathToFileURL(join(dir, 'startup.mjs')).href }]),
        {
          id: 'reader',
          name: pathToFileURL(join(dir, 'reader.mjs')).href,
          inject: ['demoStartup'],
          config: { port: expression('ctx.demoStartup.port ?? 3080') },
        },
        ...(options.withObjReader === true
          ? [{
              id: 'reader-obj',
              name: pathToFileURL(join(dir, 'reader-obj.mjs')).href,
              inject: { demoStartup: { required: true } },
              config: { port: expression('ctx.demoStartup.port ?? 3080') },
            }]
          : []),
      ],
    }]
    const ctx = new Context()
    await ctx.plugin(Loader)
    ctx.loader.builtins.include = Include
    provideCmdline(ctx, { args, exit: (code) => void observed.exits.push(code) })
    await ctx.loader.create({
      name: 'cordis:include',
      config: { path: pathToFileURL(join(dir, 'cordis.yml')).href, patches: structuredClone(composition) },
    })
    await ctx.loader.await()
    return {
      ...observed,
      ctx,
      dispose: async () => {
        await ctx.fiber.dispose()
        internals.stdout = process.stdout
        internals.stderr = process.stderr
        rmSync(dir, { recursive: true, force: true })
      },
    }
  } catch (err) {
    internals.stdout = process.stdout
    internals.stderr = process.stderr
    rmSync(dir, { recursive: true, force: true })
    throw err
  }
}

async function runCase1(): Promise<void> {
  const c = 'case_1_v01_loader_include_boot_and_inject_forms'
  const r1 = await bootFixture(['--port', '8080'], { withObjReader: true })
  assert.deepEqual(r1.started, { port: 8080 })
  assert.deepEqual(r1.startedObj, { port: 8080 })
  assert.deepEqual(r1.exits, [])
  await r1.dispose()

  const r2 = await bootFixture([])
  assert.deepEqual(r2.started, { port: 3080 })
  assert.deepEqual(r2.exits, [])
  await r2.dispose()

  trace(c, 1, 'loader_include_boot_values', {
    flag_port: r1.started?.port,
    flag_exits: r1.exits,
    default_port: r2.started?.port,
    default_exits: r2.exits,
    obj_inject_port: r1.startedObj?.port,
    obj_inject_exits: r1.exits,
  })

  const rHelp = await bootFixture(['--help'])
  assert.equal(rHelp.out.includes('Usage: demo'), true)
  assert.equal(rHelp.started, undefined)
  assert.deepEqual(rHelp.exits, [0])
  await rHelp.dispose()

  const rReject = await bootFixture(['--port', 'abc'])
  assert.equal(rReject.out.includes('--port must be a number'), true)
  assert.equal(rReject.started, undefined)
  assert.deepEqual(rReject.exits, [1])
  await rReject.dispose()

  trace(c, 2, 'loader_include_help_and_reject', {
    help_has_usage: rHelp.out.includes('Usage: demo'),
    help_started: rHelp.started !== undefined,
    help_exits: rHelp.exits,
    reject_has_port_err: rReject.out.includes('--port must be a number'),
    reject_started: rReject.started !== undefined,
    reject_exits: rReject.exits,
  })
  casePass(c)
}

async function runCase2(): Promise<void> {
  const c = 'case_2_v02_provide_cmdline_snapshot_and_guards'
  const ctxSnap = new Context()
  const args = ['--resume', 'abc']
  provideCmdline(ctxSnap, { args, exit: () => {} })
  args.push('--tampered')
  const snapAfter = [...(ctxSnap.cmdlineArgs?.get() ?? [])]
  const isFrozen = Object.isFrozen(ctxSnap.cmdlineArgs?.get())
  assert.deepEqual(snapAfter, ['--resume', 'abc'])
  assert.equal(isFrozen, true)

  const ctxReuse = new Context()
  provideCmdline(ctxReuse, { args: ['--port', '8080'], exit: () => {} })
  const parseOnce = (): { port?: number } => {
    let values: { port?: number } = {}
    const program = demoCommand()
    program.action(() => { values = resolveDemo(program) })
    parseCmdline(ctxReuse, program)
    return values
  }
  const v1 = parseOnce()
  const v2 = parseOnce()
  assert.equal(v1.port, 8080)
  assert.equal(v2.port, 8080)

  const ctxNoOwn = new Context()
  provideCmdline(ctxNoOwn, { args: [], exit: () => {} })
  let noOwnValues: Record<string, unknown> | undefined
  const progNoOwn = demoCommand()
  progNoOwn.action(() => { noOwnValues = resolveDemo(progNoOwn) as Record<string, unknown> })
  parseCmdline(ctxNoOwn, progNoOwn)
  const absentDemo = ctxNoOwn.get('demoStartup' as never) === undefined
  await ctxNoOwn.fiber.dispose()

  trace(c, 1, 'snapshot_freeze_reuse_and_no_own', {
    after_tamper: snapAfter,
    is_frozen: isFrozen,
    parse1_port: v1.port,
    parse2_port: v2.port,
    still_frozen: Object.isFrozen(ctxReuse.cmdlineArgs?.get()),
    no_own_values_empty: Object.keys(noOwnValues ?? {}).length === 0,
    demo_startup_absent: absentDemo,
  })

  let missingLauncherOk = false
  try {
    parseCmdline(new Context(), demoCommand())
  } catch (err: unknown) {
    missingLauncherOk = err instanceof Error && err.message.includes('the launcher must provide ctx.cmdlineArgs and ctx.appExit')
  }
  assert.equal(missingLauncherOk, true)

  let missingActionOk = false
  const ctxAct = new Context()
  provideCmdline(ctxAct, { args: [], exit: () => {} })
  try {
    parseCmdline(ctxAct, demoCommand())
  } catch (err: unknown) {
    missingActionOk = err instanceof Error && err.message.includes('no command in the program declares an action')
  }
  assert.equal(missingActionOk, true)

  const ctxSub = new Context()
  const subExits: number[] = []
  let subErr = ''
  internals.stderr = { write: (chunk: string) => { subErr += chunk; return true } }
  try {
    provideCmdline(ctxSub, { args: ['serve'], exit: (code) => void subExits.push(code) })
    const rootProg = new Command().name('demo')
    const child = rootProg.command('serve')
    child.action(() => { child.error('error: serve rejected') })
    parseCmdline(ctxSub, rootProg)
  } finally {
    internals.stderr = process.stderr
  }
  assert.equal(subErr.includes('serve rejected'), true)
  assert.deepEqual(subExits, [1])

  trace(c, 2, 'missing_launcher_missing_action_and_subcommand', {
    missing_launcher_ok: missingLauncherOk,
    missing_action_ok: missingActionOk,
    sub_has_rejected: subErr.includes('serve rejected'),
    sub_exits: subExits,
  })
  casePass(c)
}

function runCase3(): void {
  const c = 'case_3_v03_error_rethrow_and_structural_detection'
  const ctx = new Context()
  const exits: number[] = []
  provideCmdline(ctx, { args: [], exit: (code) => void exits.push(code) })

  let errMsg = ''
  try {
    const p = demoCommand().action(() => { throw new Error('action exploded') })
    parseCmdline(ctx, p)
  } catch (err: unknown) {
    errMsg = err instanceof Error ? err.message : ''
  }
  assert.equal(errMsg, 'action exploded')

  let thrownStr = ''
  try {
    const p = demoCommand().action(() => {
      const s: unknown = 'action threw a string'
      throw s
    })
    parseCmdline(ctx, p)
  } catch (err: unknown) {
    thrownStr = typeof err === 'string' ? err : ''
  }
  assert.equal(thrownStr, 'action threw a string')

  let threwNull = false
  try {
    const p = demoCommand().action(() => {
      const n: unknown = null
      throw n
    })
    parseCmdline(ctx, p)
  } catch (err: unknown) {
    threwNull = err === null
  }
  assert.equal(threwNull, true)

  let threwFuncSpoof = false
  try {
    const fnErr = Object.assign(() => {}, { code: 'commander.fake', exitCode: 7 })
    const p = demoCommand().action(() => { throw fnErr })
    parseCmdline(ctx, p)
  } catch (err: unknown) {
    threwFuncSpoof = typeof err === 'function'
  }
  assert.equal(threwFuncSpoof, true)

  let threwWrongPrefix = false
  try {
    const p = demoCommand().action(() => { throw { code: 'custom.err', exitCode: 3 } })
    parseCmdline(ctx, p)
  } catch (err: unknown) {
    threwWrongPrefix = typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 'custom.err'
  }
  assert.equal(threwWrongPrefix, true)

  let threwNonNumExit = false
  try {
    const p = demoCommand().action(() => { throw { code: 'commander.strExit', exitCode: '1' } })
    parseCmdline(ctx, p)
  } catch (err: unknown) {
    threwNonNumExit = typeof err === 'object' && err !== null && (err as { exitCode?: unknown }).exitCode === '1'
  }
  assert.equal(threwNonNumExit, true)

  trace(c, 1, 'rethrow_non_commander_errors', {
    threw_err_msg: errMsg,
    threw_str: thrownStr,
    threw_null: threwNull,
    threw_func_spoof: threwFuncSpoof,
    threw_wrong_prefix: threwWrongPrefix,
    threw_non_num_exit: threwNonNumExit,
  })

  const crossExits: number[] = []
  const ctxCross = new Context()
  provideCmdline(ctxCross, { args: [], exit: (code) => void crossExits.push(code) })
  const pCross = demoCommand().action(() => { throw { code: 'commander.customExit', exitCode: 42 } })
  parseCmdline(ctxCross, pCross)

  const zeroExits: number[] = []
  const ctxZero = new Context()
  provideCmdline(ctxZero, { args: [], exit: (code) => void zeroExits.push(code) })
  const pZero = demoCommand().action(() => { throw { code: 'commander.helpDisplayed', exitCode: 0 } })
  parseCmdline(ctxZero, pZero)

  trace(c, 2, 'structural_commander_error_cross_realm', {
    cross_realm_exits: crossExits,
    cross_realm_zero_exit: zeroExits,
  })
  casePass(c)
}

async function runCase4(): Promise<void> {
  const c = 'case_4_v04_exit_on_stdin_end_lifecycle_and_readiness'

  // (A) EOF + disposal unbinds
  const ctxA = new Context()
  const stdinA = new TestStdin()
  const exitsA: number[] = []
  internals.stdin = stdinA
  provideCmdline(ctxA, { args: [], exit: (code) => void exitsA.push(code), ready: readyApp })
  exitOnStdinEnd(ctxA, 'test.stdin')
  stdinA.end()
  const eofSnapshot = [...exitsA]
  await ctxA.fiber.dispose()
  stdinA.emit('end')
  const afterDisposeSnapshot = [...exitsA]
  assert.deepEqual(eofSnapshot, [0])
  assert.deepEqual(afterDisposeSnapshot, [0])

  // (B) readableEnded already true
  const ctxB = new Context()
  const stdinB = new TestStdin()
  const exitsB: number[] = []
  stdinB.readableEnded = true
  internals.stdin = stdinB
  provideCmdline(ctxB, { args: [], exit: (code) => void exitsB.push(code), ready: readyApp })
  exitOnStdinEnd(ctxB, 'test.stdin')
  await Promise.resolve()
  await ctxB.fiber.dispose()
  assert.deepEqual(exitsB, [0])

  // (C) microtask cancelled when disposed before queued handler runs
  const ctxC = new Context()
  const stdinC = new TestStdin()
  const exitsC: number[] = []
  let queued: (() => void) | undefined
  const origQueueMicrotask = globalThis.queueMicrotask
  globalThis.queueMicrotask = (listener: () => void) => {
    queued = listener
  }
  stdinC.readableEnded = true
  internals.stdin = stdinC
  try {
    provideCmdline(ctxC, { args: [], exit: (code) => void exitsC.push(code), ready: readyApp })
    exitOnStdinEnd(ctxC, 'test.stdin')
    await ctxC.fiber.dispose()
    queued?.()
  } finally {
    globalThis.queueMicrotask = origQueueMicrotask
    internals.stdin = process.stdin
  }
  assert.deepEqual(exitsC, [])

  trace(c, 1, 'eof_dispose_already_ended_and_microtask_cancel', {
    eof_exits: eofSnapshot,
    after_dispose_exits: afterDisposeSnapshot,
    already_ended_exits: exitsB,
    microtask_cancelled_exits: exitsC,
  })

  // (D) Delayed AppReady commit
  const ctxD = new Context()
  const stdinD = new TestStdin()
  const exitsD: number[] = []
  const readyD = controlledAppReady()
  internals.stdin = stdinD
  provideCmdline(ctxD, { args: [], exit: (code) => void exitsD.push(code), ready: readyD.service })
  exitOnStdinEnd(ctxD, 'test.stdin')
  stdinD.end()
  const beforeCommit = [...exitsD]
  readyD.commit()
  const afterCommit = [...exitsD]
  await ctxD.fiber.dispose()

  // (E) Multiple 'end' emissions after EOF trigger exit only once
  const ctxE = new Context()
  const stdinE = new TestStdin()
  const exitsE: number[] = []
  internals.stdin = stdinE
  provideCmdline(ctxE, { args: [], exit: (code) => void exitsE.push(code), ready: readyApp })
  exitOnStdinEnd(ctxE, 'test.stdin')
  stdinE.emit('end')
  stdinE.emit('end')
  await ctxE.fiber.dispose()
  internals.stdin = process.stdin

  // (F) Missing appExit / missing appReady guards
  let missingBothOk = false
  try {
    exitOnStdinEnd(new Context(), 'test.stdin')
  } catch (err: unknown) {
    missingBothOk = err instanceof Error && err.message.includes('launcher must provide ctx.appExit and ctx.appReady')
  }
  let missingReadyOk = false
  const ctxNoReady = new Context()
  provideCmdline(ctxNoReady, { args: [], exit: () => {} })
  try {
    exitOnStdinEnd(ctxNoReady, 'test.stdin')
  } catch (err: unknown) {
    missingReadyOk = err instanceof Error && err.message.includes('launcher must provide ctx.appExit and ctx.appReady')
  }

  trace(c, 2, 'delayed_ready_and_missing_guards', {
    before_commit_exits: beforeCommit,
    after_commit_exits: afterCommit,
    once_only_exits: exitsE,
    missing_both_ok: missingBothOk,
    missing_ready_ok: missingReadyOk,
  })
  casePass(c)
}

async function main(): Promise<void> {
  await runCase1()
  await runCase2()
  runCase3()
  await runCase4()
  rawStdoutLog('ALL_SPEC_PASS|4')
}

await main()
