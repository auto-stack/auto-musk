// Behavioral trace probe for PLAN-185 (`@deepseek-ai/dsh-workspace-changes` Slice 2/2).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Config, apply, inject, name } from './rc/packages/deliverables/workspace-changes/src/index.ts'
import { TurnRecorder } from './rc/packages/deliverables/workspace-changes/src/recorder.ts'

function emit(caseId: string, step: number, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, op: caseId, step, ...fields })}`)
}

function captureErr(fn: () => unknown): string {
  try {
    fn()
    return 'NO_ERROR'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

interface FakeCtx {
  ctx: Record<string, unknown>
  handlers: Map<string, Array<(...a: unknown[]) => unknown>>
  provided: Map<string, unknown>
  effects: Array<() => unknown>
  events: Array<{ type: string; seq: number; data: Record<string, unknown> }>
  logs: string[]
  emit: (name: string, ...args: unknown[]) => unknown
  runEffects: () => Promise<void>
}

function makeFakeCtx(subprocess: Record<string, unknown>, fsSvc?: Record<string, unknown>): FakeCtx {
  const handlers = new Map<string, Array<(...a: unknown[]) => unknown>>()
  const provided = new Map<string, unknown>()
  const effects: Array<() => unknown> = []
  const logs: string[] = []
  const events: Array<{ type: string; seq: number; data: Record<string, unknown> }> = []
  const ctx: Record<string, unknown> = {
    subprocess,
    fs: fsSvc ?? { processPath: (t: { path: string }) => t.path },
    logger: {
      info: (m: string) => { logs.push(`info:${m}`) },
      warn: (m: string) => { logs.push(`warn:${m}`) },
    },
    effect: (fn: () => () => unknown) => {
      const cleanup = fn()
      effects.push(cleanup)
      return cleanup
    },
    provide: (key: string, svc: unknown) => { provided.set(key, svc) },
    on: (ev: string, fn: (...a: unknown[]) => unknown) => {
      const list = handlers.get(ev) ?? []
      list.push(fn)
      handlers.set(ev, list)
      return () => {}
    },
  }
  return {
    ctx,
    handlers,
    provided,
    effects,
    events,
    logs,
    emit: (ev: string, ...args: unknown[]) => {
      const fns = handlers.get(ev) ?? []
      return fns[0]?.(...args)
    },
    runEffects: async () => {
      for (const e of effects) await e()
    },
  }
}

function makeSession(id: string, header: Record<string, unknown>, events: Array<{ type: string; seq: number; data: Record<string, unknown> }>) {
  return {
    id,
    header,
    append(type: string, data: Record<string, unknown>) {
      const ev = { type, seq: events.length, data }
      events.push(ev)
      return ev
    },
  }
}

function case1ConfigAndEligibility(): void {
  const cid = 'case_1_config_and_eligibility'
  const defaults = Config({})
  let resolveCalls = 0
  const fake = makeFakeCtx({ resolveExecutable: () => { resolveCalls++; return Promise.reject(new Error('no git')) } })
  const badZero = captureErr(() => apply(fake.ctx as never, { ...defaults, timeoutMs: 0 }))
  const badFrac = captureErr(() => apply(fake.ctx as never, { ...defaults, outputMaxBytes: 1.5 }))
  const badNeg = captureErr(() => apply(fake.ctx as never, { ...defaults, maxFiles: -1 }))
  const badNan = captureErr(() => apply(fake.ctx as never, { ...defaults, maxFileBytes: Number.NaN }))
  const badBig = captureErr(() => apply(fake.ctx as never, { ...defaults, diffTimeoutMs: Number.MAX_SAFE_INTEGER + 1 }))
  emit(cid, 1, {
    name,
    inject,
    defaults,
    badZero,
    badFrac,
    badNeg,
    badNan,
    badBig,
  })

  apply(fake.ctx as never, defaults)
  const svc = fake.provided.get('workspaceChanges') as { summary: (id: string, seq: number) => unknown }
  const sub = makeSession('s-sub', { cwd: '/ws', origin: 'subagent' }, fake.events)
  const del = makeSession('s-del', { cwd: '/ws', delegationDepth: 1 }, fake.events)
  const nocwd = makeSession('s-no', {}, fake.events)
  const top = makeSession('s-top', { cwd: '/ws' }, fake.events)
  fake.emit('session/event', sub, { type: 'turn/start', seq: 0, data: { turn: 1 } })
  fake.emit('session/event', del, { type: 'turn/start', seq: 0, data: { turn: 1 } })
  fake.emit('session/event', nocwd, { type: 'turn/start', seq: 0, data: { turn: 1 } })
  const resolveCallsBeforeTop = resolveCalls
  fake.emit('session/event', top, { type: 'turn/start', seq: 0, data: { turn: 1 } })
  const resolveCallsAfterTop = resolveCalls
  emit(cid, 2, {
    hasService: svc !== undefined,
    subUndef: svc.summary('s-sub', 0) === undefined,
    delUndef: svc.summary('s-del', 0) === undefined,
    noCwdUndef: svc.summary('s-no', 0) === undefined,
    topUndefBeforeRecord: svc.summary('s-top', 0) === undefined,
    resolveCallsBeforeTop,
    resolveCallsAfterTop,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2FileToolCaptureWithoutGit(): Promise<void> {
  const cid = 'case_2_file_tool_capture_without_git'
  const root = mkdtempSync(join(tmpdir(), 'dsh-wc-p185-c2-'))
  try {
    const aPath = join(root, 'a.txt')
    const binPath = join(root, 'b.bin')
    const bigPath = join(root, 'big.txt')
    writeFileSync(aPath, 'one\ntwo\n')
    writeFileSync(binPath, Uint8Array.of(65, 0, 66))
    writeFileSync(bigPath, 'x'.repeat(17))
    const tmpFile = join(tmpdir(), `dsh-wc-tmp-excl-${Date.now()}.txt`)

    const fake = makeFakeCtx({ resolveExecutable: () => Promise.reject(new Error('no git')) })
    apply(fake.ctx as never, { timeoutMs: 5000, outputMaxBytes: 1024, maxFiles: 10, maxFileBytes: 16, diffTimeoutMs: 100 })
    const svc = fake.provided.get('workspaceChanges') as {
      summary: (id: string, seq: number) => Record<string, unknown> | undefined
      diff: (id: string, seq: number, idx: number, sig: AbortSignal) => Promise<Record<string, unknown> | undefined>
    }
    const session = makeSession('s-cap', { cwd: root }, fake.events)
    fake.emit('session/event', session, { type: 'turn/start', seq: 0, data: { turn: 1 } })
    const actor = { agent: { session } }
    await fake.emit('tools/pre-execute', actor, () => Promise.resolve('pre-ok'))
    await fake.emit('fs/write-intent', { path: aPath }, actor, () => Promise.resolve('w-a'))
    await fake.emit('fs/write-intent', { path: binPath }, actor, () => Promise.resolve('w-b'))
    await fake.emit('fs/write-intent', { path: bigPath }, actor, () => Promise.resolve('w-big'))
    await fake.emit('fs/write-intent', { path: tmpFile }, actor, () => Promise.resolve('w-tmp'))
    writeFileSync(aPath, 'one\nTWO\n')
    writeFileSync(binPath, Uint8Array.of(65, 0, 67))
    writeFileSync(bigPath, 'y'.repeat(18))
    const tr = session.append('tool/result', { turn: 1 })
    fake.emit('session/event', session, tr)
    await fake.emit('agent/turn-stopping', { agent: { session }, turn: 1 })

    const ann = fake.events.find(e => e.type === 'workspace/changes')!
    const sum = svc.summary('s-cap', ann.seq)!
    const files = sum.files as Array<{ path: string; display: string; added: number; deleted: number; binary?: boolean; oversized?: boolean }>
    const sig = new AbortController().signal
    const d0 = await svc.diff('s-cap', ann.seq, 0, sig)
    const d1 = await svc.diff('s-cap', ann.seq, 1, sig)
    const d2 = await svc.diff('s-cap', ann.seq, 2, sig)
    emit(cid, 1, {
      eventType: ann.type,
      turn: sum.turn,
      total: sum.total,
      added: sum.added,
      deleted: sum.deleted,
      hasSnapshot: sum.snapshot !== undefined,
      files,
      d0,
      d1Kind: d1?.kind,
      d2Kind: d2?.kind,
    })

    const bareRes = await fake.emit('fs/write-intent', { path: aPath }, undefined, () => Promise.resolve('bare-ok'))
    const evCountBeforeEnd = fake.events.length
    fake.emit('session/event', session, { type: 'turn/end', seq: 99, data: { turn: 1 } })
    await fake.emit('tools/pre-execute', actor, () => Promise.resolve('after-end'))
    const evCountAfterEnd = fake.events.length
    fake.emit('session/disposed', session)
    await fake.runEffects()
    const sumAfter = svc.summary('s-cap', ann.seq)
    const diffAfter = await svc.diff('s-cap', ann.seq, 0, sig)
    emit(cid, 2, {
      bareRes,
      noDupOnEnd: evCountBeforeEnd === evCountAfterEnd,
      sumAfterUndef: sumAfter === undefined,
      diffAfterUndef: diffAfter === undefined,
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case3GitSnapshotAndRecorder(): Promise<void> {
  const cid = 'case_3_git_snapshot_and_recorder'
  const root = mkdtempSync(join(tmpdir(), 'dsh-wc-p185-c3-'))
  try {
    const responses = [
      { exitCode: 0, stdout: `${root}\n${root}/.git\n${root}/.git/objects\n` },
      { exitCode: 0, stdout: '' },
      { exitCode: 0, stdout: '1111111111111111111111111111111111111111\n' },
      { exitCode: 0, stdout: '' },
      { exitCode: 0, stdout: '2222222222222222222222222222222222222222\n' },
      { exitCode: 0, stdout: '1\t0\ttracked.txt\x00' },
      { exitCode: 0, stdout: '100644 blob aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 4\ttracked.txt\x00' },
      { exitCode: 0, stdout: '100644 blob bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb 8\ttracked.txt\x00' },
      { exitCode: 0, stdout: 'one\n' },
      { exitCode: 0, stdout: 'one\ntwo\n' },
    ]
    let idx = 0
    const sub = {
      resolveExecutable: () => Promise.resolve('/usr/local/bin/git'),
      spawn() {
        const r = responses[idx++] ?? { exitCode: 0, stdout: '' }
        const mk = (text: string) => ({ readFrom: () => ({ text, lossy: false, nextOffset: text.length }) })
        return {
          collected: { stdout: mk(r.stdout), stderr: mk('') },
          done: Promise.resolve({ exitCode: r.exitCode, signal: null }),
          terminate() {},
        }
      },
    }
    const fake = makeFakeCtx(sub)
    apply(fake.ctx as never, { timeoutMs: 5000, outputMaxBytes: 1024, maxFiles: 10, maxFileBytes: 1024, diffTimeoutMs: 100 })
    const svc = fake.provided.get('workspaceChanges') as {
      summary: (id: string, seq: number) => Record<string, unknown> | undefined
      diff: (id: string, seq: number, idx: number, sig: AbortSignal) => Promise<Record<string, unknown> | undefined>
    }
    const session = makeSession('s-git', { cwd: root }, fake.events)
    fake.emit('session/event', session, { type: 'turn/start', seq: 0, data: { turn: 1 } })
    const actor = { agent: { session } }
    await fake.emit('tools/pre-execute', actor, () => Promise.resolve(undefined))
    const tr = session.append('tool/result', { turn: 1 })
    fake.emit('session/event', session, tr)
    await fake.emit('agent/turn-stopping', { agent: { session }, turn: 1 })
    const ann = fake.events.find(e => e.type === 'workspace/changes')!
    const sum = svc.summary('s-git', ann.seq)!
    const sig = new AbortController().signal
    const diff0 = await svc.diff('s-git', ann.seq, 0, sig)
    emit(cid, 1, {
      turn: sum.turn,
      total: sum.total,
      added: sum.added,
      deleted: sum.deleted,
      snapshot: sum.snapshot,
      files: sum.files,
      diff0,
    })

    const warnings: string[] = []
    const badGit = {
      run: () => Promise.reject(new Error('spawn git failed')),
    }
    const rec = new TurnRecorder(
      makeSession('s-fail', { cwd: root }, []) as never,
      root,
      {
        git: Promise.resolve(badGit as never),
        tempRoot: root,
        maxFiles: 10,
        maxFileBytes: 1024,
        diffTimeoutMs: 100,
        warn: (m) => { warnings.push(m) },
      },
    )
    rec.start(1)
    await rec.settled()
    const badSeq = rec.summary(99)
    const badDiff = await rec.diff(ann.seq, 0, sig)
    await rec.dispose()
    await fake.runEffects()
    emit(cid, 2, {
      warnCount: warnings.length,
      warnPrefix: warnings[0]?.startsWith('workspace-changes:') ?? false,
      badSeqUndef: badSeq === undefined,
      badDiffUndef: badDiff === undefined,
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  case1ConfigAndEligibility()
  await case2FileToolCaptureWithoutGit()
  await case3GitSnapshotAndRecorder()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
