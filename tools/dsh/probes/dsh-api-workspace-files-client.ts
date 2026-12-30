import { Context } from './rc/vendor/cordis/src/index.ts'
import { remoteErrorOf } from './rc/packages/typert/protocol/src/index.ts'
import { ChangeFeed } from './rc/packages/api/workspace-files/src/client/change-feed.ts'
import { createFileResourceProvider } from './rc/packages/api/workspace-files/src/client/provider.ts'
import { apply, inject } from './rc/packages/api/workspace-files/src/client/index.ts'
import type { SessionId } from './rc/packages/core/session/src/types.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await Promise.resolve()
}

function makeAbort(): { signal: AbortSignal; abort: () => void } {
  const ctl = new AbortController()
  return { signal: ctl.signal, abort: () => ctl.abort() }
}

function defer<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}

function makeQueueStream<T>() {
  const queue: Array<IteratorResult<{ value: T; accept: () => void }>> = []
  let wake: (() => void) | undefined
  let ended = false
  let disposed = false
  const push = (value: T) => {
    queue.push({ done: false, value: { value, accept: () => undefined } })
    wake?.(); wake = undefined
  }
  const end = () => {
    ended = true
    queue.push({ done: true, value: undefined })
    wake?.(); wake = undefined
  }
  const stream = {
    dispose: async () => { disposed = true },
    [Symbol.asyncIterator]: () => ({
      next: async (): Promise<IteratorResult<{ value: T; accept: () => void }>> => {
        while (queue.length === 0 && !ended) {
          await new Promise<void>((r) => { wake = r })
        }
        return queue.shift() ?? { done: true, value: undefined }
      },
    }),
  }
  return { stream, push, end, isDisposed: () => disposed }
}

async function case1(): Promise<void> {
  const cid = 'case_1_change_feed_share_bind_and_refresh'
  let streamOpens = 0
  const qs = makeQueueStream<Record<string, unknown>>()
  const remote = {
    $stream: () => {
      streamOpens += 1
      return qs.stream
    },
    workspaceFiles: {
      stat: async () => ({ ok: true as const, value: { absolutePath: '/ws/a.txt', version: 'v1' } }),
      changes: () => ({ [Symbol.asyncIterator]: () => ({ next: async () => ({ done: true, value: undefined }) }) }),
    },
  }
  const feed = new ChangeFeed(remote as never)
  const a1 = makeAbort()
  const a2 = makeAbort()
  const f1 = feed.follow('s1' as SessionId, 'a.txt', a1.signal)
  const f2 = feed.follow('s1' as SessionId, 'a.txt', a2.signal)
  f1.bind('C:\\ws\\a.txt')
  qs.push({ kind: 'ready' })
  const r1 = await f1.ready
  const r2 = await f2.ready
  const it1 = f1[Symbol.asyncIterator]()
  const it2 = f2[Symbol.asyncIterator]()

  qs.push({ kind: 'change', change: { absolutePath: 'C:/ws/other.txt', version: 'vx' } })
  qs.push({ kind: 'change', change: { absolutePath: 'C:/ws/a.txt', version: 'v2' } })
  qs.push({ kind: 'change', change: { absolutePath: 'C:/ws/a.txt', absent: true } })
  const n1a = await it1.next()
  const n1b = await it1.next()
  const n2a = await it2.next()
  emit(cid, 1, 'share_bind_and_edit_kinds', {
    streamOpens,
    r1,
    r2,
    f1FirstKind: n1a.value?.kind,
    f1FirstVer: n1a.value?.kind === 'changed' ? n1a.value.version : '',
    f1SecondKind: n1b.value?.kind,
    f2FirstKind: n2a.value?.kind,
  })

  qs.push({ kind: 'ready' })
  const ref1 = await it1.next()
  a1.abort()
  await flush()
  const dispBefore = qs.isDisposed()
  a2.abort()
  await feed.settle()
  emit(cid, 2, 'reconnect_refresh_and_last_dispose', {
    refreshKind: ref1.value?.kind,
    dispBefore,
    dispAfter: qs.isDisposed(),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_change_feed_preabort_openafter_and_end'
  const preCtl = makeAbort()
  preCtl.abort()
  let preOpens = 0
  const preFeed = new ChangeFeed({
    $stream: () => { preOpens += 1; return makeQueueStream().stream },
    workspaceFiles: { stat: async () => { throw new Error('unused') }, changes: () => ({}) },
  } as never)
  const pf = preFeed.follow('s1' as SessionId, 'x', preCtl.signal)
  const preReady = await pf.ready
  const preNext = await pf[Symbol.asyncIterator]().next()
  emit(cid, 1, 'preaborted_follow_never_opens', {
    preOpens,
    preReady,
    preDone: preNext.done,
  })

  const dClose = defer<void>()
  let opened2 = false
  let callIdx = 0
  const feed2 = new ChangeFeed({
    $stream: (opts: { open: (s: AbortSignal) => AsyncIterable<unknown>; ended: () => Error }) => {
      callIdx += 1
      const myIdx = callIdx
      const s = makeQueueStream<Record<string, unknown>>()
      if (myIdx === 1) {
        const endMsg = opts.ended().message
        const wrapped = {
          dispose: () => dClose.promise,
          [Symbol.asyncIterator]: () => s.stream[Symbol.asyncIterator](),
          _endMsg: endMsg,
        }
        s.end()
        return wrapped
      }
      const gen = opts.open(makeAbort().signal)
      const it = gen[Symbol.asyncIterator]()
      void it.next()
      return s.stream
    },
    workspaceFiles: {
      stat: async () => { throw new Error('unused') },
      changes: () => {
        opened2 = true
        return { [Symbol.asyncIterator]: () => ({ next: async () => ({ done: true, value: undefined }) }) }
      },
    },
  } as never)
  const f1 = feed2.follow('s1' as SessionId, 'z.txt', makeAbort().signal)
  const endReady = await f1.ready
  await flush()
  const f2 = feed2.follow('s1' as SessionId, 'z.txt', makeAbort().signal)
  await flush()
  const openedWhileClosing = opened2
  dClose.resolve()
  await flush()
  const openedAfterClose = opened2
  f2.dispose()
  await feed2.settle()
  emit(cid, 2, 'open_after_predecessor_and_end', {
    endReady,
    openedWhileClosing,
    openedAfterClose,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_provider_addresses_stat_and_dedup'
  const dummyFeed = new ChangeFeed({
    $stream: () => makeQueueStream().stream,
    workspaceFiles: { stat: async () => { throw new Error('unused') }, changes: () => ({}) },
  } as never)
  const p0 = createFileResourceProvider({ workspaceFiles: { stat: async () => { throw new Error('unused') } } } as never, dummyFeed)
  const badRes = (await p0.open('https://example.com/x', { signal: makeAbort().signal })[Symbol.asyncIterator]().next()).value
  const absRes = (await p0.open('dsh-resource://file/absolute/etc/hosts', { signal: makeAbort().signal })[Symbol.asyncIterator]().next()).value
  emit(cid, 1, 'address_rejection_codes', {
    badCode: badRes?.ok === false ? remoteErrorOf(badRes.error)?.code : '',
    absCode: absRes?.ok === false ? remoteErrorOf(absRes.error)?.code : '',
  })

  const qs = makeQueueStream<Record<string, unknown>>()
  let statCalls = 0
  let curStat: { ok: true; value: { absolutePath: string; version: string; bytes: number } } | { ok: false; error: Error } = {
    ok: true as const,
    value: { absolutePath: '/ws/f.txt', version: 'v1', bytes: 10 },
  }
  const remote = {
    $stream: () => qs.stream,
    workspaceFiles: {
      stat: async () => {
        statCalls += 1
        return curStat
      },
      changes: () => ({}),
    },
  }
  const feed = new ChangeFeed(remote as never)
  const prov = createFileResourceProvider(remote as never, feed)
  const ac = makeAbort()
  const it = prov.open('dsh-resource://file/session/s1/f.txt', { signal: ac.signal })[Symbol.asyncIterator]()
  qs.push({ kind: 'ready' })
  const y0 = (await it.next()).value
  const p1 = it.next()
  qs.push({ kind: 'change', change: { absolutePath: '/ws/f.txt', version: 'v1' } }) // dup version skipped
  await flush()
  const callsAfterDupV1 = statCalls
  curStat = { ok: true as const, value: { absolutePath: '/ws/f.txt', version: 'v2', bytes: 12 } }
  qs.push({ kind: 'change', change: { absolutePath: '/ws/f.txt', version: 'v2' } }) // triggers restat #2
  const y1 = (await p1).value
  curStat = { ok: false as const, error: new Error('gone') }
  qs.push({ kind: 'change', change: { absolutePath: '/ws/f.txt', absent: true } }) // triggers restat #3 -> err
  const y2 = (await it.next()).value
  const p3 = it.next()
  qs.push({ kind: 'change', change: { absolutePath: '/ws/f.txt', absent: true } }) // skipped while current===undefined
  await flush()
  const callsAfterDupAbsent = statCalls
  curStat = { ok: true as const, value: { absolutePath: '/ws/f.txt', version: 'v3', bytes: 15 } }
  qs.push({ kind: 'change', change: { absolutePath: '/ws/f.txt', version: 'v3' } }) // triggers restat #4 -> ok
  const y3 = (await p3).value
  await it.return?.(undefined)
  emit(cid, 2, 'provider_dedup_and_recovery', {
    v0: y0?.ok ? y0.value.version : '',
    callsAfterDupV1,
    v1: y1?.ok ? y1.value.version : '',
    y2Ok: y2?.ok,
    callsAfterDupAbsent,
    v3: y3?.ok ? y3.value.version : '',
    statCalls,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_client_inject_apply_and_settle'
  const qs = makeQueueStream<Record<string, unknown>>()
  let registeredProto = ''
  let released = false
  let effectFn: (() => Promise<void>) | undefined
  const ctx = new Context()
  ctx.provide('remote', {
    $stream: () => qs.stream,
    workspaceFiles: {
      stat: async () => ({ ok: true as const, value: { absolutePath: '/ws/a.txt', version: 'v1' } }),
      changes: () => ({}),
    },
  } as never)
  ctx.provide('remote.workspaceFiles', {} as never)
  ctx.provide('resources', {
    register: (p: { protocol: string }) => {
      registeredProto = p.protocol
      return () => { released = true }
    },
  } as never)
  ctx.effect = ((setup: () => () => Promise<void>) => {
    effectFn = setup()
    return () => undefined
  }) as typeof ctx.effect
  apply(ctx)
  emit(cid, 1, 'inject_and_register', {
    inject,
    registeredProto,
  })

  await effectFn!()
  emit(cid, 2, 'apply_dispose_and_settle', {
    released,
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

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
