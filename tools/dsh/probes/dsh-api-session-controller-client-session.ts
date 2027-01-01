// Behavioral differential probe for PLAN-220 (`@deepseek-ai/dsh-api-session-controller/client/sessions/session`).
import {
  JUMP_PAGE_MESSAGES,
  PAGE_MESSAGES,
  Session,
} from './rc/packages/api/session-controller/src/client/sessions/session.ts'
import { RemoteStream } from './rc/packages/api/gateway/src/client/remote-stream.ts'
import { RemoteError } from './rc/packages/typert/protocol/src/index.ts'
import { SessionSeq } from './rc/packages/core/session/src/types.ts'
import { ProjectionValueStore } from './rc/packages/api/session-controller/src/client/sessions/projection-store.ts'
import { createScope } from './rc/packages/api/session-controller/src/client/scope.ts'
import { Context } from './rc/vendor/cordis/src/index.ts'

function trace(cid: string, step: number, payload: string): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op: 'check', payload })}`)
}

async function flushMicrotasks(n = 12): Promise<void> {
  for (let i = 0; i < n; i++) await Promise.resolve()
}

function makeWire(seq: number, type: string, data: any, surfaceOp?: string): any {
  const ev: any = { seq, time: 1700000000000 + seq, type, data }
  if (surfaceOp !== undefined) ev.surfaceOp = surfaceOp
  return { event: ev }
}

function snapSummary(s: any): string {
  return [
    `sid=${s.sessionId}`,
    `open=${s.openState}`,
    `err=${s.openError ? s.openError.code : 'null'}`,
    `more=${s.hasMore}`,
    `part=${s.historyWasPartial}`,
    `lo=${s.loadingOlder}`,
    `hst=${s.historyLoadStatus}`,
    `run=${s.running}`,
    `sub=${s.subagent ? `${s.subagent.address.parentSessionId}:${s.subagent.address.childSessionId}:${s.subagent.address.mode}` : 'null'}`,
    `rm=${s.removed}`,
    `pe=${s.promptError ? `${s.promptError.op}:${s.promptError.error.code}` : 'null'}`,
    `bl=${s.blank}`,
    `lae=${s.lastAgentError === null ? 'null' : s.lastAgentError}`,
    `pa=${s.promptAttempted}`,
    `aft=${s.awaitingFirstTurn}`,
    `ps=${s.pendingSubmissions.length}`,
  ].join(',')
}

// Install deterministic Date.now, Intl.DateTimeFormat, requestAnimationFrame, console.error hooks
const origDateNow = Date.now
const origIntl = Intl.DateTimeFormat
const origRAF = (globalThis as any).requestAnimationFrame
const origConsoleError = console.error

let fakeNow = 1700000000100
let rafQueue: (() => void)[] = []
let loggedErrors: string[] = []

function installHooks(): void {
  fakeNow = 1700000000100
  rafQueue = []
  loggedErrors = []
  Date.now = () => fakeNow
  ;(Intl as any).DateTimeFormat = function () {
    return { resolvedOptions: () => ({ timeZone: 'Asia/Tokyo' }) }
  }
  ;(globalThis as any).requestAnimationFrame = (cb: () => void) => {
    rafQueue.push(cb)
    return rafQueue.length
  }
  console.error = (label: unknown, err: unknown) => {
    const msg = err && typeof err === 'object' && 'message' in err ? String((err as any).message) : String(err)
    loggedErrors.push(`${String(label)}|${msg}`)
  }
}

function flushRAF(): void {
  const batch = rafQueue.slice()
  rafQueue = []
  for (const cb of batch) cb()
}

function restoreHooks(): void {
  Date.now = origDateNow
  ;(Intl as any).DateTimeFormat = origIntl
  ;(globalThis as any).requestAnimationFrame = origRAF
  console.error = origConsoleError
}

function makeFakeConn(): any {
  return {
    generation: {
      getSnapshot: () => 1,
      subscribe: () => () => {},
    },
  }
}

function makeParkedIterator(signal: AbortSignal | undefined): AsyncIterableIterator<any> {
  let done = false
  let wake: ((step: IteratorResult<any>) => void) | null = null
  const onAbort = () => {
    done = true
    const w = wake
    wake = null
    if (w) w({ value: undefined, done: true })
  }
  if (signal) {
    if (signal.aborted) onAbort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  const it: AsyncIterableIterator<any> = {
    next: () => {
      if (done) return Promise.resolve({ value: undefined, done: true })
      return new Promise((resolve) => {
        wake = resolve
      })
    },
    return: () => {
      done = true
      if (signal) signal.removeEventListener('abort', onAbort)
      const w = wake
      wake = null
      if (w) w({ value: undefined, done: true })
      return Promise.resolve({ value: undefined, done: true })
    },
    [Symbol.asyncIterator]() { return it },
  }
  return it
}

function makeScriptedFollow(script: any[]): any {
  let idx = 0
  return {
    next: () => {
      if (idx < script.length) {
        const v = script[idx++]
        if (v && v.__park) return makeParkedIterator(v.signal).next()
        return Promise.resolve({ value: v, done: false })
      }
      return Promise.resolve({ value: undefined, done: true })
    },
    return: () => Promise.resolve({ value: undefined, done: true }),
    [Symbol.asyncIterator]() { return this },
  }
}

function makeBaseRemote(overrides: any = {}): any {
  const conn = makeFakeConn()
  return {
    $stream: (opts: any) => new RemoteStream(conn, {
      name: opts.name,
      open: opts.open,
      ended: opts.ended,
      ...(opts.carrierFailed ? { carrierFailed: opts.carrierFailed } : {}),
    }),
    connection: conn,
    commands: {
      execute: overrides.commandsExecute ?? (async () => ({ ok: true, value: { id: 'cmd-1' } })),
    },
    session: {
      prompt: overrides.sessionPrompt ?? (async () => ({ ok: true, value: { accepted: true } })),
      attachment: overrides.sessionAttachment ?? (async () => ({ ok: true, value: { attachment: { id: 'att-1' }, data: 'AQID' } })),
      updateQueue: overrides.sessionUpdateQueue ?? (async () => ({ ok: true, value: { accepted: true } })),
      cancel: overrides.sessionCancel ?? (async () => ({ ok: true, value: { accepted: true } })),
      rename: overrides.sessionRename ?? (async () => ({ ok: true, value: { title: 'Renamed', seq: 7 } })),
      page: overrides.sessionPage ?? (async () => ({ ok: true, value: { records: [], hasMore: false } })),
      follow: overrides.sessionFollow ?? ((_body: any, signal?: AbortSignal) => makeParkedIterator(signal)),
    },
    subagents: {
      prompt: overrides.subagentsPrompt ?? (async () => ({ ok: true, value: { ok: true } })),
      interruptByUser: overrides.subagentsInterrupt ?? (async () => ({ ok: true, value: { accepted: true } })),
    },
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_lifecycle_verbs_and_subagent'
  installHooks()
  try {
    let engaged = 0
    const promptLog: string[] = []
    const proj = new ProjectionValueStore()
    const remote = makeBaseRemote({
      sessionPrompt: async (body: any) => {
        promptLog.push(`${body.sessionId}|${body.mode}|${body.clientTimeZone}|${typeof body.requestId === 'string' && body.requestId.length > 0}`)
        return { ok: true, value: { accepted: true } }
      },
      sessionUpdateQueue: async (body: any) => {
        promptLog.push(`uq:${body.sessionId}|${body.itemId}|${body.action}`)
        return { ok: true, value: { accepted: true } }
      },
      commandsExecute: async (_sid: any, line: string) => ({
        ok: true,
        value: line === '/hit' ? { id: 'c1' } : undefined,
      }),
    })
    const sess = new Session('s1' as any, remote, {
      projections: proj,
      onEngaged: () => { engaged++ },
    })
    const s0 = snapSummary(sess.getSnapshot())
    // bindScope / double bind / unbind / rebind
    const rootCtx = new Context()
    const scope = createScope(rootCtx, 'agent-1')
    sess.bindScope(scope.ctx as any)
    let doubleBindErr = ''
    try {
      sess.bindScope(scope.ctx as any)
    } catch (e: any) {
      doubleBindErr = e.message
    }
    sess.unbindScope()
    sess.bindScope(scope.ctx as any)

    const pOk = await sess.prompt([{ type: 'text', text: 'hi' }], 'queue')
    const s1 = snapSummary(sess.getSnapshot())
    const attOk = await sess.readAttachment({ id: 'img-1', mediaType: 'image/png' } as any)
    const attBytes = attOk.ok ? Array.from(attOk.value.data).join(',') : 'ERR'
    const uqOk = await sess.updateQueue('m1' as any, 'remove' as any)
    const rnOk = await sess.rename('New Title')
    const titleVal = proj.get('title')
    const titleSeq = proj.seqOf('title')
    const cmdHit = await sess.command('/hit')
    const cmdMiss = await sess.command('/miss')

    trace(
      cid,
      1,
      `pm=${PAGE_MESSAGES},jpm=${JUMP_PAGE_MESSAGES}|s0=${s0}|db=${doubleBindErr}|pOk=${pOk.ok}|eng=${engaged}|s1=${s1}|pl=${promptLog.join(';')}|att=${attOk.ok}:${attBytes}|uq=${uqOk.ok}|rn=${rnOk.ok}:${titleVal}@${titleSeq}|cmd=${cmdHit.ok && cmdHit.value.matched}:${cmdMiss.ok && cmdMiss.value.matched}`,
    )

    // Folded prompt failure resets firstPromptPendingTurn & sets promptError; cancel folded failure sets op=stop
    const failRemote = makeBaseRemote({
      sessionPrompt: async () => ({ ok: false, error: new RemoteError('session/busy', 'busy', {}) }),
      sessionCancel: async () => ({ ok: false, error: new RemoteError('session/no-turn', 'none', {}) }),
    })
    const sessFail = new Session('s-fail' as any, failRemote)
    const pFail = await sessFail.prompt([{ type: 'text', text: 'x' }], 'queue')
    const sFail1 = snapSummary(sessFail.getSnapshot())
    // Probe whether firstPromptPendingTurn was reset on rejection
    sessFail.handleBlank(false)
    const failAftLeak = sessFail.getSnapshot().awaitingFirstTurn
    sessFail.handleBlank(true)
    const cFail = await sessFail.cancel()
    const sFail2 = snapSummary(sessFail.getSnapshot())

    // Rejecting remote propagates unchanged with promptError=null
    const rejRemote = makeBaseRemote({
      sessionPrompt: async () => { throw new Error('assembly fault') },
      sessionCancel: async () => { throw new Error('assembly fault') },
    })
    const sessRej = new Session('s-rej' as any, rejRemote)
    let rejP = ''
    let rejC = ''
    try { await sessRej.prompt([{ type: 'text', text: 'x' }], 'queue') } catch (e: any) { rejP = e.message }
    try { await sessRej.cancel() } catch (e: any) { rejC = e.message }
    const sRej = sessRej.getSnapshot().promptError === null

    // Subagent: file rejected locally without calling remote; text routed; unknown mode resolved from projection
    let subCalled = 0
    let subInterrupt = ''
    const subProj = new ProjectionValueStore()
    subProj.apply('subagent', { mode: 'continuable' }, SessionSeq(3))
    const subRemote = makeBaseRemote({
      subagentsPrompt: async (body: any) => {
        subCalled++
        return { ok: true, value: { childSessionId: body.childSessionId } }
      },
      subagentsInterrupt: async (cidArg: string) => {
        subInterrupt = cidArg
        return { ok: true, value: { accepted: true } }
      },
    })
    const sessSub = new Session('child-1' as any, subRemote, {
      projections: subProj,
      address: { parentSessionId: 'p1' as any, childSessionId: 'child-1' as any, mode: 'unknown' },
    })
    const subFileRes = await sessSub.prompt([{ type: 'file', attachment: { id: 'f1' } } as any], 'queue')
    const subFileCode = !subFileRes.ok ? subFileRes.error.code : 'OK'
    const subFileCalled = subCalled
    const subTextRes = await sessSub.prompt([{ type: 'text', text: 'go' }], 'steer')
    await sessSub.cancel()
    sessSub.handleRunning(true)
    sessSub.handleBlank(true)
    const keepNotBlank = sessSub.getSnapshot().blank
    sessSub.handleRemoved()
    sessSub.handleAgentError('boom')
    const sSub = snapSummary(sessSub.getSnapshot())

    trace(
      cid,
      2,
      `pFail=${pFail.ok}|aftLeak=${failAftLeak}|sf1=${sFail1}|cFail=${cFail.ok}|sf2=${sFail2}|rej=${rejP}/${rejC}/${sRej}|subFile=${subFileCode}:${subFileCalled}|subText=${subTextRes.ok}:${subCalled}:${subInterrupt}|kb=${keepNotBlank}|sSub=${sSub}`,
    )
    await sess.dispose()
    await sessFail.dispose()
    await sessRej.dispose()
    await sessSub.dispose()
  } finally {
    restoreHooks()
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_open_resync_and_error_recovery'
  installHooks()
  try {
    let openCalls = 0
    let disposedCount = 0
    let capturedSubAddr = ''
    const remote = makeBaseRemote({
      sessionFollow: (body: any, signal?: AbortSignal) => {
        openCalls++
        capturedSubAddr = `${body.address.kind}:${body.address.sessionId ?? body.address.childSessionId}`
        const callNo = openCalls
        let yielded = false
        let closed = false
        let wake: ((step: IteratorResult<any>) => void) | null = null
        const onAbort = () => {
          closed = true
          const w = wake
          wake = null
          if (w) w({ value: undefined, done: true })
        }
        if (signal) {
          if (signal.aborted) onAbort()
          else signal.addEventListener('abort', onAbort, { once: true })
        }
        const it: AsyncIterableIterator<any> = {
          next: () => {
            if (closed) return Promise.resolve({ value: undefined, done: true })
            if (!yielded) {
              yielded = true
              if (callNo === 2) {
                return Promise.reject(new RemoteError('gateway/unavailable', 'down', {}))
              }
              return Promise.resolve({
                value: {
                  type: 'snapshot',
                  cursor: callNo === 1 ? 5 : 9,
                  records: [makeWire(callNo === 1 ? 5 : 9, 'custom/ping', { n: callNo })],
                  hasMore: callNo === 1,
                  projections: { asOfSeq: callNo === 1 ? 5 : 9, values: { title: `T${callNo}` } },
                  assistantStream: { revision: 0 },
                },
                done: false,
              })
            }
            return new Promise((resolve) => { wake = resolve })
          },
          return: () => {
            disposedCount++
            closed = true
            if (signal) signal.removeEventListener('abort', onAbort)
            const w = wake
            wake = null
            if (w) w({ value: undefined, done: true })
            return Promise.resolve({ value: undefined, done: true })
          },
          [Symbol.asyncIterator]() { return it },
        }
        return it
      },
    })
    const sess = new Session('s2' as any, remote)
    // resync on cold is no-op
    await sess.resync()
    const coldCalls = openCalls
    const p1 = sess.open()
    const p2 = sess.open()
    const samePromise = p1 === p2
    await p1
    const sOpen1 = snapSummary(sess.getSnapshot())
    const title1 = sess.projections.get('title')
    const evLen1 = sess.eventSource.getSnapshot().entries.length

    // open while already open is immediate
    await sess.open()
    const afterReopenCalls = openCalls

    trace(cid, 1, `cold=${coldCalls}|same=${samePromise}|calls=${afterReopenCalls}|addr=${capturedSubAddr}|t1=${title1}|el1=${evLen1}|s1=${sOpen1}`)

    // resync hits callNo=2 which rejects with RemoteError -> openState='error'
    await sess.resync()
    const sErr = snapSummary(sess.getSnapshot())

    // configureSubagent with changed address triggers resync (callNo=3 succeeds)
    sess.configureSubagent({ parentSessionId: 'p2' as any, childSessionId: 'c2' as any, mode: 'continuable' })
    await flushMicrotasks(24)
    const sOpen3 = snapSummary(sess.getSnapshot())
    const title3 = sess.projections.get('title')

    trace(cid, 2, `sErr=${sErr}|addr3=${capturedSubAddr}|t3=${title3}|disp=${disposedCount}|s3=${sOpen3}`)
    await sess.dispose()
  } finally {
    restoreHooks()
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_pagination_load_older_and_jump'
  installHooks()
  try {
    const pageCalls: string[] = []
    let pageMode = 'normal'
    let jumpStep = 0
    let restartCount = 0
    const remote = makeBaseRemote({
      sessionFollow: (_body: any, signal?: AbortSignal) => {
        restartCount++
        let yielded = false
        const parked = makeParkedIterator(signal)
        const it: AsyncIterableIterator<any> = {
          next: () => {
            if (!yielded) {
              yielded = true
              return Promise.resolve({
                value: {
                  type: 'snapshot',
                  cursor: 10,
                  records: [
                    makeWire(8, 'custom/ping', { k: 8 }),
                    makeWire(9, 'custom/ping', { k: 9 }),
                    makeWire(10, 'custom/ping', { k: 10 }),
                  ],
                  hasMore: true,
                  projections: { asOfSeq: 10, values: {} },
                  assistantStream: { revision: 0 },
                },
                done: false,
              })
            }
            return parked.next()
          },
          return: () => parked.return!(),
          [Symbol.asyncIterator]() { return it },
        }
        return it
      },
      sessionPage: async (body: any) => {
        pageCalls.push(`${body.throughSeq}:${body.turnWindow?.minMessages}`)
        if (pageMode === 'normal') {
          return {
            ok: true,
            value: {
              records: [makeWire(6, 'custom/ping', { k: 6 }), makeWire(7, 'custom/ping', { k: 7 })],
              hasMore: true,
            },
          }
        }
        if (pageMode === 'defer') {
          return {
            ok: true,
            value: {
              records: [makeWire(4, 'custom/ping', { k: 4 }), makeWire(5, 'custom/ping', { k: 5 })],
              hasMore: true,
            },
          }
        }
        if (pageMode === 'noprogress') {
          return {
            ok: true,
            value: {
              records: [makeWire(4, 'custom/ping', { k: 4 })],
              hasMore: true,
            },
          }
        }
        if (pageMode === 'jump1') {
          if (jumpStep === 0) {
            jumpStep++
            return { ok: true, value: { records: [makeWire(2, 'custom/ping', { k: 2 }), makeWire(3, 'custom/ping', { k: 3 })], hasMore: true } }
          }
          jumpStep++
          return { ok: true, value: { records: [makeWire(0, 'custom/ping', { k: 0 }), makeWire(1, 'custom/ping', { k: 1 })], hasMore: false } }
        }
        return { ok: true, value: { records: [], hasMore: false } }
      },
    })
    const sess = new Session('s3' as any, remote)
    await sess.open()
    await sess.loadOlder()
    const seqs1 = sess.eventSource.getSnapshot().entries.map((e: any) => e.event.seq).join(',')
    const st1 = sess.getSnapshot().historyLoadStatus

    pageMode = 'defer'
    await sess.loadOlder({ deferConsumption: true })
    const stDefer = sess.getSnapshot().historyLoadStatus
    const seqsDefer = sess.eventSource.getSnapshot().entries.map((e: any) => e.event.seq).join(',')
    const c1 = sess.consumeOlder()
    const c2 = sess.consumeOlder()
    const seqsAfterConsume = sess.eventSource.getSnapshot().entries.map((e: any) => e.event.seq).join(',')

    trace(cid, 1, `seqs1=${seqs1}|st1=${st1}|def=${stDefer}:${seqsDefer}|c=${c1}/${c2}|seqs2=${seqsAfterConsume}`)

    // No-progress error
    pageMode = 'noprogress'
    await sess.loadOlder()
    const stNoProg = sess.getSnapshot().historyLoadStatus

    // loadThrough loops backwards with JUMP_PAGE_MESSAGES=200 and prepends reversed-flat once
    pageMode = 'jump1'
    await sess.loadThrough(SessionSeq(0))
    const seqsJump = sess.eventSource.getSnapshot().entries.map((e: any) => e.event.seq).join(',')
    const stJump = sess.getSnapshot().historyLoadStatus
    const moreJump = sess.getSnapshot().hasMore

    // No-op jump when hasMore is false
    await sess.loadThrough(SessionSeq(0))

    trace(cid, 2, `np=${stNoProg}|jump=${stJump}:more=${moreJump}:seqs=${seqsJump}|calls=${pageCalls.join(';')}|rc=${restartCount}|err=${loggedErrors.length}`)
    await sess.dispose()
  } finally {
    restoreHooks()
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_pending_submissions_assistant_stream_and_dispose'
  installHooks()
  try {
    let followControl: { push: (f: any) => void } | null = null
    const retireLog: string[] = []
    let acceptCount = 0
    const proj = new ProjectionValueStore()
    const remote = makeBaseRemote({
      sessionFollow: (_body: any, signal?: AbortSignal) => {
        const queue: any[] = []
        let waiter: ((step: IteratorResult<any>) => void) | null = null
        let closed = false
        const onAbort = () => {
          closed = true
          const w = waiter
          waiter = null
          if (w) w({ value: undefined, done: true })
        }
        if (signal) {
          if (signal.aborted) onAbort()
          else signal.addEventListener('abort', onAbort, { once: true })
        }
        followControl = {
          push(frame: any) {
            if (closed) return
            if (waiter) {
              const w = waiter
              waiter = null
              w({ value: frame, done: false })
            } else {
              queue.push(frame)
            }
          },
        }
        const it: AsyncIterableIterator<any> = {
          next: () => {
            if (queue.length > 0) return Promise.resolve({ value: queue.shift(), done: false })
            if (closed) return Promise.resolve({ value: undefined, done: true })
            return new Promise((resolve) => { waiter = resolve })
          },
          return: () => {
            closed = true
            if (signal) signal.removeEventListener('abort', onAbort)
            const w = waiter
            waiter = null
            if (w) w({ value: undefined, done: true })
            return Promise.resolve({ value: undefined, done: true })
          },
          [Symbol.asyncIterator]() { return it },
        }
        return it
      },
    })
    const sess = new Session('s4' as any, remote, { projections: proj })
    const openP = sess.open()
    followControl!.push({
      type: 'snapshot',
      cursor: 0,
      records: [makeWire(0, 'custom/ping', { init: true })],
      hasMore: false,
      projections: { asOfSeq: 0, values: { inbox: { 'next-turn': [], 'next-step': [] } } },
      assistantStream: { revision: 0 },
    })
    await openP

    // Unaccepted echo is hidden; abandon retires as failed
    const hAb = sess.beginSubmission({
      mode: 'queue',
      text: 'drop',
      attachments: [],
      onRetire: (r) => retireLog.push(`ab:${r.reason}`),
    })
    const hiddenLen = sess.getSnapshot().pendingSubmissions.length
    hAb.abandon()

    // Accepted echo via prompt receipt, spliced canceled retires as failed
    const hCan = sess.beginSubmission({
      mode: 'queue',
      text: 'cancel-me',
      attachments: [],
      onAccept: () => { acceptCount++ },
      onRetire: (r) => retireLog.push(`can:${r.reason}`),
    })
    await sess.prompt([{ type: 'text', text: 'cancel-me' }], 'queue', undefined, hCan.requestId)
    const afterAcceptLen = sess.getSnapshot().pendingSubmissions.length
    const placement1 = sess.getSnapshot().pendingSubmissions[0]?.placement ?? 'none'
    followControl!.push(makeWire(1, 'agent/inbox/spliced', {
      target: 'next-turn',
      start: 0,
      removedCount: 0,
      inserted: [{ role: 'user', content: [{ type: 'text', text: 'cancel-me' }], source: { kind: 'user', rpcId: hCan.requestId } }],
    }))
    await flushMicrotasks()
    // Non-overlapping splice after index 0 exercises !removed && idx_f < start_f index preservation (B2)
    followControl!.push(makeWire(2, 'agent/inbox/spliced', {
      target: 'next-turn',
      start: 1,
      removedCount: 0,
      inserted: [],
    }))
    await flushMicrotasks()
    followControl!.push(makeWire(3, 'agent/inbox/spliced', {
      target: 'next-turn',
      start: 0,
      removedCount: 1,
      inserted: [],
      outcome: 'canceled',
    }))
    await flushMicrotasks()
    const afterCancelLen = sess.getSnapshot().pendingSubmissions.length

    trace(cid, 1, `hid=${hiddenLen}|acc=${acceptCount}:${afterAcceptLen}:${placement1}|afterCan=${afterCancelLen}|ret1=${retireLog.join(',')}`)

    // Admitted user/message waits for RAF, then retires as observed; assistant-stream emits transient & settles
    sess.handleRunning(true)
    const hObs = sess.beginSubmission({
      mode: 'steer',
      text: 'steer-ok',
      attachments: [],
      onRetire: (r) => retireLog.push(`obs:${r.reason}:${r.reason === 'observed' ? r.attachments.length : -1}`),
    })
    const hDisp = sess.beginSubmission({
      mode: 'queue',
      text: 'unsettled',
      attachments: [],
      onRetire: (r) => retireLog.push(`disp:${r.reason}`),
    })
    await sess.prompt([{ type: 'text', text: 'steer-ok' }], 'steer', undefined, hObs.requestId)
    const steerPlace = sess.getSnapshot().pendingSubmissions[0]?.placement ?? 'none'
    followControl!.push(makeWire(4, 'user/message', {
      role: 'user',
      content: [
        { type: 'image', attachment: { id: 'img-9', mediaType: 'image/png' } },
        { type: 'text', text: 'steer-ok' },
      ],
      source: { kind: 'user', rpcId: hObs.requestId },
    }, 'append'))
    await flushMicrotasks()
    const beforeRafLen = sess.getSnapshot().pendingSubmissions.length
    flushRAF()
    const afterRafLen = sess.getSnapshot().pendingSubmissions.length

    // Assistant stream: start -> chunk -> end(abandoned)
    followControl!.push({
      type: 'assistant-stream',
      frame: { type: 'start', revision: 1, attemptId: 'a1', startedAfterSeq: 4, turn: 1, step: 1 },
    })
    followControl!.push({
      type: 'assistant-stream',
      frame: { type: 'chunk', revision: 2, attemptId: 'a1', index: 0, time: 1700000000200, chunk: { type: 'text-delta', index: 0, text: 'Hel' } },
    })
    await flushMicrotasks()
    const transCount = sess.eventSource.getSnapshot().entries.filter((e: any) => e.type === 'transient').length
    followControl!.push({
      type: 'assistant-stream',
      frame: { type: 'end', revision: 3, attemptId: 'a1', index: 1, outcome: { kind: 'abandoned' } },
    })
    await flushMicrotasks()
    const transAfterEnd = sess.eventSource.getSnapshot().entries.filter((e: any) => e.type === 'transient').length

    // dispose retires unsettled hDisp as failed
    void hDisp
    await sess.dispose()
    trace(cid, 2, `place=${steerPlace}|raf=${beforeRafLen}->${afterRafLen}|trans=${transCount}->${transAfterEnd}|ret2=${retireLog.join(',')}`)
  } finally {
    restoreHooks()
  }
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
