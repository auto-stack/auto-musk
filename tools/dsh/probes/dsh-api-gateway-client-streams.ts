import {
  ClientUplinkQueue,
  RemoteStreamCarrierError,
  RemoteStreamMuxClient,
} from './rc/packages/api/gateway/src/client/stream-client.ts'
import { RemoteStream } from './rc/packages/api/gateway/src/client/remote-stream.ts'
import { RemoteSnapshotStream } from './rc/packages/api/gateway/src/client/snapshot-stream.ts'
import { RemoteJournalStream } from './rc/packages/api/gateway/src/client/journal-stream.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 12; i++) await Promise.resolve()
}

function makeMockSocket() {
  const listeners = new Map<string, Array<(ev: any) => void>>()
  const sent: string[] = []
  const sock: any = {
    readyState: 0,
    addEventListener(type: string, fn: (ev: any) => void) {
      const list = listeners.get(type) ?? []
      list.push(fn)
      listeners.set(type, list)
    },
    removeEventListener(type: string, fn: (ev: any) => void) {
      const list = listeners.get(type) ?? []
      listeners.set(type, list.filter(x => x !== fn))
    },
    send(data: string) {
      sent.push(data)
    },
    close() {
      sock.readyState = 3
      const list = [...(listeners.get('close') ?? [])]
      for (const fn of list) fn({})
    },
    trigger(type: string, ev: any = {}) {
      if (type === 'open') sock.readyState = 1
      const list = [...(listeners.get(type) ?? [])]
      for (const fn of list) fn(ev)
    },
  }
  return { sock, sent }
}

async function case1(): Promise<void> {
  const cid = 'case_1_uplink_queue_and_mux_client'
  const q = new ClientUplinkQueue('demo/up')
  q.push('a')
  q.end()
  let afterEndErr = ''
  try { q.push('b') } catch (e: any) { afterEndErr = e.message }
  const s1 = await q.next()
  const s2 = await q.next()
  q.close()
  let afterCloseErr = ''
  try { q.push('c') } catch (e: any) { afterCloseErr = e.message }
  emit(cid, 1, 'uplink_queue', {
    v1: s1.value,
    d1: s1.done,
    d2: s2.done,
    afterEndErr,
    afterCloseErr,
  })

  const mock = makeMockSocket()
  const mux = new RemoteStreamMuxClient(() => mock.sock, false)
  mux.start()
  const ac = new AbortController()
  const up = new ClientUplinkQueue('demo/echo')
  up.push('u1')
  up.end()
  const it = mux.open('demo/echo', { k: 1 }, ac.signal, up)
  const pNext1 = it.next()
  mock.sock.trigger('open')
  await flush()
  const openMsg = JSON.parse(mock.sent[0])
  const sid = openMsg.streamId
  mock.sock.trigger('message', { data: JSON.stringify({ type: 'item', streamId: sid, value: 'r1' }) })
  const r1 = await pNext1
  const pNext2 = it.next()
  mock.sock.trigger('message', { data: JSON.stringify({ type: 'end', streamId: sid }) })
  const r2 = await pNext2
  await mux.close()
  const closeOk = true
  const sentTypes = mock.sent.map(x => JSON.parse(x).type)
  emit(cid, 2, 'mux_client', {
    openType: openMsg.type,
    openEp: openMsg.endpoint,
    sentTypes,
    r1: r1.value,
    r2Done: r2.done,
    closeOk,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_remote_stream_reconnect_and_terminal'
  const conn: any = {
    generation: {
      getSnapshot: () => 1,
      subscribe: () => () => {},
    },
  }
  let opens = 0
  let carrierCount = 0
  const rs = new RemoteStream<string>(conn, {
    name: 'demo',
    open() {
      opens++
      const n = opens
      return {
        [Symbol.asyncIterator]() {
          let sent = false
          return {
            async next() {
              if (!sent) {
                sent = true
                return { value: `g${n}`, done: false }
              }
              if (n === 1) throw new RemoteStreamCarrierError('drop-1')
              throw new Error('boom-terminal')
            },
          }
        },
      }
    },
    ended: accepted => new Error(`ended:${accepted}`),
    carrierFailed: () => { carrierCount++ },
  })
  const it = rs[Symbol.asyncIterator]()
  const i1 = await it.next()
  i1.value.accept()
  const i2 = await it.next()
  i2.value.accept()
  let termCode = ''
  let termMsg = ''
  try {
    await it.next()
  } catch (e: any) {
    termCode = e.code
    termMsg = e.message
  }
  await rs.dispose()
  emit(cid, 1, 'reconnect_terminal', {
    g1: i1.value.generation,
    v1: i1.value.value,
    g2: i2.value.generation,
    v2: i2.value.value,
    carrierCount,
    termCode,
    termMsg,
  })

  let secondConsumerErr = ''
  try {
    rs[Symbol.asyncIterator]()
  } catch (e: any) {
    secondConsumerErr = e.message
  }
  emit(cid, 2, 'single_consumer', { secondConsumerErr })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_snapshot_stream_protocol'
  const makeFakeStream = (items: Array<{ generation: number; value: any }>) => {
    let idx = 0
    return {
      restart() {},
      async dispose() {},
      [Symbol.asyncIterator]() {
        return {
          async next() {
            if (idx < items.length) {
              const cur = items[idx++]
              return { value: { ...cur, signal: new AbortController().signal, accept() {} }, done: false }
            }
            return { value: undefined, done: true }
          },
        }
      },
    }
  }

  const events: string[] = []
  let fail1 = ''
  const sn1 = new RemoteSnapshotStream<any, any>(
    makeFakeStream([
      { generation: 1, value: { kind: 'snap', n: 1 } },
      { generation: 1, value: { kind: 'delta', d: 2 } },
      { generation: 2, value: { kind: 'snap', n: 10 } },
    ]) as any,
    {
      name: 's1',
      isSnapshot: (v: any): v is any => v.kind === 'snap',
      replace: (v: any) => events.push(`R:${v.n}`),
      update: (v: any) => events.push(`U:${v.d}`),
      failed: (e: any) => { fail1 = e.message },
    },
  )
  sn1.start()
  await flush()
  await sn1.dispose()
  emit(cid, 1, 'snap_normal', { events, fail1 })

  let dupCode = ''
  let dupMsg = ''
  const sn2 = new RemoteSnapshotStream<any, any>(
    makeFakeStream([
      { generation: 1, value: { kind: 'snap', n: 1 } },
      { generation: 1, value: { kind: 'snap', n: 2 } },
    ]) as any,
    {
      name: 'dup',
      isSnapshot: (v: any): v is any => v.kind === 'snap',
      replace() {},
      update() {},
      failed: (e: any) => { dupCode = e.code; dupMsg = e.message },
    },
  )
  sn2.start()
  await flush()
  await sn2.dispose()

  let updCode = ''
  let updMsg = ''
  const sn3 = new RemoteSnapshotStream<any, any>(
    makeFakeStream([{ generation: 1, value: { kind: 'delta', d: 1 } }]) as any,
    {
      name: 'early',
      isSnapshot: (v: any): v is any => v.kind === 'snap',
      replace() {},
      update() {},
      failed: (e: any) => { updCode = e.code; updMsg = e.message },
    },
  )
  sn3.start()
  await flush()
  await sn3.dispose()
  emit(cid, 2, 'snap_violations', { dupCode, dupMsg, updCode, updMsg })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_journal_stream_append_prepend_repair'
  const changes: string[] = []
  let failedMsg = ''
  const frameQueue: Array<{ generation: number; value: any }> = [
    { generation: 1, value: { type: 'opened', cursor: 2, page: { entries: [{ seq: 2 }], hasMore: true } } },
    { generation: 1, value: { type: 'entry', entry: { seq: 2 } } },
    { generation: 1, value: { type: 'entry', entry: { seq: 3 } } },
  ]
  const factory = {
    $stream() {
      let idx = 0
      return {
        signal: new AbortController().signal,
        restart() {},
        async dispose() {},
        [Symbol.asyncIterator]() {
          return {
            async next() {
              if (idx < frameQueue.length) {
                const cur = frameQueue[idx++]
                return { value: { ...cur, signal: new AbortController().signal, accept() {} }, done: false }
              }
              return new Promise<any>(() => {})
            },
          }
        },
      }
    },
  }
  class TestJournal extends RemoteJournalStream<{ entries: any[]; hasMore: boolean }, { seq: number }, number, { tail: boolean }, string> {
    protected follow() { return (async function* () {})() }
    protected async readPage(_req: any, through: number) {
      if (through === 3) return { entries: [{ seq: 1 }], hasMore: false }
      return { entries: [{ seq: 2 }, { seq: 3 }, { seq: 4 }], hasMore: false }
    }
    protected repairRequest() { return { tail: false } }
  }
  const j = new TestJournal(factory as any, {
    name: 'j',
    emptyCursor: 0,
    entries: p => p.entries,
    hasMore: p => p.hasMore,
    first: e => e.seq,
    last: e => e.seq,
    compare: (a, b) => a - b,
    follows: (a, b) => b === a + 1,
    publish: c => {
      if (c.type === 'append') changes.push(`A:${c.entry.seq}`)
      else if (c.type === 'replace') changes.push(`R:${c.entries.map(e => e.seq).join(',')}`)
      else if (c.type === 'prepend') changes.push(`P:${c.entries.map(e => e.seq).join(',')}`)
      else changes.push(`N:${c.notification}`)
    },
    failed: (e: any) => { failedMsg = e.message },
  })
  await j.open({ tail: true })
  await flush()
  await j.prepend({ tail: false })
  emit(cid, 1, 'journal_open_append_prepend', { changes, failedMsg })

  const changes2: string[] = []
  let fail2 = ''
  const q2: Array<{ generation: number; value: any }> = [
    { generation: 1, value: { type: 'opened', cursor: 2, page: { entries: [{ seq: 2 }], hasMore: true } } },
    { generation: 1, value: { type: 'entry', entry: { seq: 4 } } },
    { generation: 2, value: { type: 'opened', cursor: 1, page: { entries: [{ seq: 1 }], hasMore: false } } },
  ]
  const factory2 = {
    $stream() {
      let idx = 0
      return {
        signal: new AbortController().signal,
        restart() {},
        async dispose() {},
        [Symbol.asyncIterator]() {
          return {
            async next() {
              if (idx < q2.length) {
                const cur = q2[idx++]
                return { value: { ...cur, signal: new AbortController().signal, accept() {} }, done: false }
              }
              return new Promise<any>(() => {})
            },
          }
        },
      }
    },
  }
  class TestJournal2 extends RemoteJournalStream<{ entries: any[]; hasMore: boolean }, { seq: number }, number, { tail: boolean }, string> {
    protected follow() { return (async function* () {})() }
    protected async readPage() {
      return { entries: [{ seq: 2 }, { seq: 3 }, { seq: 4 }], hasMore: false }
    }
    protected repairRequest() { return { tail: false } }
  }
  const j2 = new TestJournal2(factory2 as any, {
    name: 'j2',
    emptyCursor: 0,
    entries: p => p.entries,
    hasMore: p => p.hasMore,
    first: e => e.seq,
    last: e => e.seq,
    compare: (a, b) => a - b,
    follows: (a, b) => b === a + 1,
    publish: c => {
      if (c.type === 'replace') changes2.push(`R:${c.entries.map(e => e.seq).join(',')}`)
      else if (c.type === 'append') changes2.push(`A:${c.entry.seq}`)
    },
    failed: (e: any) => { fail2 = e.message },
  })
  await j2.open({ tail: true })
  await flush()
  emit(cid, 2, 'journal_repair_and_resume_err', { changes2, fail2 })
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
