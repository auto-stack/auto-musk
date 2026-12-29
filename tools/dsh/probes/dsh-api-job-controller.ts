import { Context, Service } from './rc/vendor/cordis/src/index.ts'
import { RemoteError, TypertRemoteService, remoteMethods } from './rc/packages/typert/protocol/src/index.ts'
import { RemoteStream, type RemoteStreamOptions } from './rc/packages/api/gateway/src/client/index.ts'
import JobController from './rc/packages/api/job-controller/src/index.ts'
import { ClientJobsModel } from './rc/packages/api/job-controller/src/client/model.ts'
import * as JobClient from './rc/packages/api/job-controller/src/client/index.ts'
import { OutputWaiter } from './rc/packages/api/job-controller/src/wake.ts'
import type { JobFollowFrame, JobListFrame } from './rc/packages/api/job-controller/src/types.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 16; i += 1) await Promise.resolve()
}

function makeJob(id: string, owner: string | undefined, status: string, earliest: number, total: number) {
  return {
    id,
    owner,
    kind: 'bash',
    label: id,
    status,
    output: { earliest, total, dropped: earliest > 0 },
  }
}

function makeFakeRegistry() {
  const listeners: Array<(ev: Record<string, unknown>) => void> = []
  let unsubCount = 0
  let killReason: string | undefined
  let jobs: Array<ReturnType<typeof makeJob>> = [
    makeJob('j1', 's1', 'running', 0, 0),
    makeJob('ju', undefined, 'running', 0, 0),
  ]
  let failGet = false
  let failKill = false
  let chunks: Array<{ at: number; text: string; gapBefore?: boolean }> = []
  let readNext = 0
  let readLossy = false
  const reg = {
    events: {
      subscribe: (_filter: unknown, cb: (ev: Record<string, unknown>) => void) => {
        listeners.push(cb)
        return () => { unsubCount += 1 }
      },
    },
    list: (sid: string) => jobs.filter(j => j.owner === undefined || j.owner === sid),
    get: (id: string, sid?: string) => {
      if (failGet) throw new Error('unknown job')
      const found = jobs.find(j => j.id === id)
      if (!found) throw new Error(`unknown job: ${id}`)
      if (found.owner !== undefined && found.owner !== sid) throw new Error('belongs to another session')
      return found
    },
    readAt: () => ({ chunks, next: readNext, lossy: readLossy }),
    kill: (_id: string, _sid: string, reason: string) => {
      if (failKill) throw new Error('cancel-boom')
      killReason = reason
      return 'requested'
    },
  }
  return {
    reg,
    emitEvent: (ev: Record<string, unknown>) => { for (const cb of listeners) cb(ev) },
    setJobs: (next: Array<ReturnType<typeof makeJob>>) => { jobs = next },
    setRead: (c: Array<{ at: number; text: string; gapBefore?: boolean }>, next: number, lossy: boolean) => {
      chunks = c
      readNext = next
      readLossy = lossy
    },
    setFailGet: (v: boolean) => { failGet = v },
    setFailKill: (v: boolean) => { failKill = v },
    getUnsubCount: () => unsubCount,
    getKillReason: () => killReason,
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_wake_rows_and_kill'
  const waiter = OutputWaiter.create ? (OutputWaiter as unknown as { create: () => OutputWaiter }).create() : new OutputWaiter()
  waiter.wake()
  const ac = new AbortController()
  await waiter.wait(ac.signal)

  const fake = makeFakeRegistry()
  const ctx = new Context()
  ctx.provide('jobs', fake.reg as never)
  ctx.provide('typert', {} as never)
  const ctrl = new JobController(ctx, { observeFlushMs: 1, observeMaxFrameBytes: 6 })
  const rowsIt = ctrl.list({ sessionId: 's1' as never }, ac.signal)[Symbol.asyncIterator]()
  const r0 = await rowsIt.next()
  // Output event and foreign-owner event should NOT wake; unowned & own events should.
  let settled = false
  const pending = rowsIt.next()
  void pending.then(() => { settled = true })
  fake.emitEvent({ type: 'output', id: 'j1' })
  await Promise.resolve()
  await Promise.resolve()
  const wokeOnOutput = settled
  fake.setJobs([makeJob('j1', 's1', 'running', 0, 0), makeJob('j2', 's2', 'running', 0, 0), makeJob('ju', undefined, 'running', 0, 0)])
  fake.emitEvent({ type: 'registered', job: makeJob('j2', 's2', 'running', 0, 0) })
  await Promise.resolve()
  await Promise.resolve()
  const wokeOnForeign = settled
  fake.emitEvent({ type: 'registered', job: makeJob('j1', 's1', 'running', 0, 0) })
  const r1 = await pending
  ac.abort()
  const rDone = await rowsIt.next()
  emit(cid, 1, 'wake_and_rows', {
    inject: JobController.inject,
    isTrs: ctrl instanceof TypertRemoteService,
    isService: ctrl instanceof Service,
    remoteMethods: remoteMethods(ctrl),
    wokeOnOutput,
    wokeOnForeign,
    r0Ids: r0.done ? [] : r0.value.jobs.map(j => j.id),
    r1Ids: r1.done ? [] : r1.value.jobs.map(j => j.id),
    doneAfterAbort: rDone.done === true,
    unsubCount: fake.getUnsubCount(),
  })

  const killOk = ctrl.kill({ sessionId: 's1' as never, jobId: 'j1' as never })
  fake.setFailGet(true)
  let notFoundCode = ''
  let notFoundMsg = ''
  try {
    ctrl.kill({ sessionId: 's1' as never, jobId: 'j1' as never })
  } catch (e) {
    if (e instanceof RemoteError) {
      notFoundCode = e.code
      notFoundMsg = e.message
    }
  }
  fake.setFailGet(false)
  fake.setFailKill(true)
  let cancelErrIsRemote = false
  let cancelErrMsg = ''
  try {
    ctrl.kill({ sessionId: 's1' as never, jobId: 'j1' as never })
  } catch (e) {
    cancelErrIsRemote = e instanceof RemoteError
    cancelErrMsg = e instanceof Error ? e.message : String(e)
  }
  emit(cid, 2, 'kill_paths', {
    killOutcome: killOk.outcome,
    killReason: fake.getKillReason(),
    notFoundCode,
    notFoundMsg,
    cancelErrIsRemote,
    cancelErrMsg,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_observe_framing_lossy_and_removed'
  const fake = makeFakeRegistry()
  const ctx = new Context()
  ctx.provide('jobs', fake.reg as never)
  ctx.provide('typert', {} as never)
  const ctrl = new JobController(ctx, { observeFlushMs: 1, observeMaxFrameBytes: 6 })
  const ac = new AbortController()
  // Reject invalid from offset
  let badFromMsg = ''
  try {
    await ctrl.follow({ jobId: 'j1' as never, sessionId: 's1' as never, from: -1 }, ac.signal)[Symbol.asyncIterator]().next()
  } catch (e) {
    badFromMsg = e instanceof Error ? e.message : String(e)
  }
  let unsafeFromMsg = ''
  try {
    await ctrl.follow({ jobId: 'j1' as never, sessionId: 's1' as never, from: 9007199254740992 }, ac.signal)[Symbol.asyncIterator]().next()
  } catch (e) {
    unsafeFromMsg = e instanceof Error ? e.message : String(e)
  }
  // Multi-frame UTF-8 split with emoji (4 bytes) + lossy only on first frame + settled terminal status
  fake.setJobs([makeJob('j1', 's1', 'completed', 2, 12)])
  fake.setRead([
    { at: 2, text: '😀a' },   // 5 bytes
    { at: 7, text: 'bc' },    // +2 = 7 >= 6 -> flush first frame (next = 9, lossy: true)
    { at: 9, text: 'xyz' },   // 3 bytes -> second frame (next = 12, no lossy)
  ], 12, true)
  const it = ctrl.follow({ jobId: 'j1' as never, sessionId: 's1' as never }, ac.signal)[Symbol.asyncIterator]()
  const f0 = await it.next()
  const f1 = await it.next()
  const f2 = await it.next()
  const f3 = await it.next()
  emit(cid, 1, 'observe_frames_and_utf8', {
    badFromMsg,
    unsafeFromMsg,
    f0: f0.done ? null : f0.value,
    f1: f1.done ? null : f1.value,
    f2: f2.done ? null : f2.value,
    f3: f3.done ? null : f3.value,
  })

  // Removed mid-generation closes with removed job projection
  const fake2 = makeFakeRegistry()
  const ctx2 = new Context()
  ctx2.provide('jobs', fake2.reg as never)
  ctx2.provide('typert', {} as never)
  const ctrl2 = new JobController(ctx2, { observeFlushMs: 1, observeMaxFrameBytes: 64 })
  const ac2 = new AbortController()
  const it2 = ctrl2.follow({ jobId: 'j1' as never, sessionId: 's1' as never }, ac2.signal)[Symbol.asyncIterator]()
  const op2 = await it2.next()
  fake2.emitEvent({ type: 'removed', job: makeJob('j1', 's1', 'completed', 0, 0) })
  const st2 = await it2.next()
  const end2 = await it2.next()
  emit(cid, 2, 'observe_removed_mid_stream', {
    opType: op2.done ? '' : op2.value.type,
    stType: st2.done ? '' : st2.value.type,
    stStatus: st2.done || st2.value.type !== 'status' ? '' : st2.value.job.status,
    endDone: end2.done === true,
    unsubCount: fake2.getUnsubCount(),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_client_model_state_and_tail'
  const model = new ClientJobsModel()
  let notifies = 0
  const off = model.subscribe(() => { notifies += 1 })
  model.rowsReplaced('s1' as never, [makeJob('j1', 's1', 'running', 0, 0)] as never)
  const snap1 = model.getSnapshot()
  const snap1Again = model.getSnapshot()
  model.rowsReplaced('s_empty' as never, [])
  const afterEmptyNoop = notifies
  model.rowsReplaced('s1' as never, [])
  const afterClear = model.getSnapshot()
  model.observeOpened('j1' as never, { type: 'opened', job: makeJob('j1', 's1', 'running', 5, 5) as never, from: 5 })
  model.observeOutput('j1' as never, { type: 'output', chunks: [{ at: 5, text: 'hi' }], next: 7 })
  const curAfter = model.cursorOf('j1' as never)
  model.observeSettled('j1' as never)
  const settledView = model.getSnapshot().observed['j1']
  off()
  emit(cid, 1, 'model_rows_and_lifecycle', {
    sameCacheRef: snap1 === snap1Again,
    s1Count: snap1.rows['s1']?.length ?? 0,
    afterEmptyNoop,
    hasS1AfterClear: 's1' in afterClear.rows,
    curAfter,
    settledView,
    notifies,
  })

  // Pre-anchor failure, recovery on opened, surrogate-safe 128KiB tail truncation, stop
  model.observeFailed('j2' as never, 'boom')
  const failedPre = model.getSnapshot().observed['j2']
  model.observeOpened('j2' as never, { type: 'opened', job: makeJob('j2', 's1', 'running', 0, 0) as never, from: 0 })
  const bigPrefix = 'a'.repeat(131071)
  model.observeOutput('j2' as never, { type: 'output', chunks: [{ at: 0, text: `${'a'.repeat(100)}😀${bigPrefix}` }], next: 131173 })
  const truncView = model.getSnapshot().observed['j2']!
  const firstUnit = truncView.text.charCodeAt(0)
  model.observeStopped('j2' as never)
  const hasJ2AfterStop = 'j2' in model.getSnapshot().observed
  emit(cid, 2, 'model_failure_and_surrogate_tail', {
    failedPre,
    truncLen: truncView.text.length,
    truncGap: truncView.gapBefore,
    truncStartsLowSurrogate: firstUnit >= 0xDC00 && firstUnit <= 0xDFFF,
    hasJ2AfterStop,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_client_service_and_apply'
  const ctx = new Context()
  const rowsCalls: unknown[] = []
  const followCalls: unknown[] = []
  const killCalls: unknown[] = []
  const connection = {
    interactions: 'answer' as const,
    openWebSocket: () => { throw new Error('unexpected ws') },
    isLoopback: true,
    generation: { getSnapshot: () => ({ id: 1, host: { home: '/home/fixture' } }), subscribe: () => () => {} },
    state: { getSnapshot: () => 'connected' as const, subscribe: () => () => {} },
    rpc: { call: () => Promise.reject(new Error('unexpected rpc')) },
    reconnect: () => {},
    registerGenerationSource: () => () => {},
    start: () => ({ stop: () => {} }),
  }
  const job = {
    list: (req: unknown) => {
      rowsCalls.push(req)
      return (async function* (): AsyncGenerator<JobListFrame> {})()
    },
    follow: (req: unknown) => {
      followCalls.push(req)
      return (async function* (): AsyncGenerator<JobFollowFrame> {})()
    },
    kill: async (req: unknown) => {
      killCalls.push(req)
      return { ok: true as const, value: { outcome: 'requested' as const } }
    },
  }
  ctx.reflect.provide('remote', {
    $stream: <Item>(options: RemoteStreamOptions<Item>) => new RemoteStream(connection as never, options),
    job,
  })
  ctx.reflect.provide('remote.job', job)
  await ctx.plugin(JobClient)

  const stopR1 = ctx.jobs.watchRows('session-1' as never)
  const stopR2 = ctx.jobs.watchRows('session-1' as never)
  const stopO1 = ctx.jobs.observe('session-1' as never, 'bash-1' as never)
  await flush()
  const killRes = await ctx.jobs.kill('session-1' as never, 'bash-1' as never)
  emit(cid, 1, 'client_apply_and_refcount', {
    inject: JobClient.inject,
    rowsCallCount: rowsCalls.length,
    followCallCount: followCalls.length,
    killCallCount: killCalls.length,
    killRes,
  })

  stopR1()
  stopR2()
  stopO1()
  await flush()
  const snap = ctx.jobs.state.getSnapshot()
  await ctx.fiber.dispose()
  emit(cid, 2, 'client_release_and_dispose', {
    rowKeys: Object.keys(snap.rows),
    obsKeys: Object.keys(snap.observed),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
