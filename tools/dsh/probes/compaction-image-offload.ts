import { IMAGE_OFFLOAD_REQUIRED_CODE, LlmError } from '@deepseek-ai/dsh-llm'
import { offloadMessageImages } from './rc/packages/compaction/compaction-image-offload/src/project-message.ts'
import { offloadOldestImages } from './rc/packages/compaction/compaction-image-offload/src/image-offload.ts'
import { imageOffloadProjection } from './rc/packages/compaction/compaction-image-offload/src/projection.ts'
import * as plugin from './rc/packages/compaction/compaction-image-offload/src/index.ts'

function emit(case_id: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: case_id, step, op, ...payload }))
}

function img(tag: string, offloaded = false): any {
  return offloaded ? { type: 'image', tag, offloaded: true } : { type: 'image', tag }
}

function txt(text: string): any {
  return { type: 'text', text }
}

function msg(id: string, content: any[]): any {
  return { id, role: 'user', content }
}

function isOff(m: any, idx: number): boolean {
  return m.content[idx].offloaded === true
}

function tryMsg(fn: () => unknown): string {
  try {
    fn()
    return 'ok'
  } catch (e) {
    return String(e)
  }
}

function makeFakeSession(events: any[], nodes: number[], state: { appends: any[]; derived: Map<number, any> }): any {
  return {
    surface: { nodes },
    eventAt(seq: number) {
      return events[seq]
    },
    deriveEventMessage(ev: any) {
      if (state.derived.has(ev.seq)) return state.derived.get(ev.seq)
      if (ev.type === 'user/message') return ev.data
      if (ev.type === 'tool/result' || ev.type === 'assistant/message') return ev.data.message
      return null
    },
    append(type: string, data: any) {
      state.appends.push({ type, data })
      for (const tg of data.targets) {
        const cur = state.derived.get(tg.seq)
          ?? (events[tg.seq].type === 'user/message' ? events[tg.seq].data : events[tg.seq].data.message)
        state.derived.set(tg.seq, offloadMessageImages(cur, tg.imageIndexes))
      }
    },
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_offload_message_images_and_errors'
  const orig = msg('m1', [txt('hi'), img('a'), img('b')])
  const out: any = offloadMessageImages(orig, [1])
  emit(id, 1, 'offload_message', {
    origUnchanged: !isOff(orig, 1) && !isOff(orig, 2),
    outImg0Off: isOff(out, 1),
    outImg1Off: isOff(out, 2),
    sharedText: orig.content[0] === out.content[0],
    sharedImg0: orig.content[1] === out.content[1],
    changedImg1: orig.content[2] !== out.content[2],
    frozen: Object.isFrozen(out) && Object.isFrozen(out.content) && Object.isFrozen(out.content[2]),
  })
  const errAlready = tryMsg(() => offloadMessageImages(out, [1]))
  const errMissing = tryMsg(() => offloadMessageImages(out, [5]))
  emit(id, 2, 'offload_errors', {
    alreadyOffloadedErr: errAlready.includes('image index 1 is already offloaded'),
    missingErr: errMissing.includes('image index 5 does not exist'),
    outMarksOk: !isOff(out, 1) && isOff(out, 2),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_projection_validation_and_replay'
  const u0 = { type: 'user/message', seq: 0, data: msg('u0', [img('i0'), img('i1')]) }
  const t1 = { type: 'tool/result', seq: 1, data: { turn: 1, step: 1, message: msg('t1', [img('t0'), img('t1')]) } }
  const a2 = { type: 'assistant/message', seq: 2, data: { turn: 1, step: 1, message: msg('a2', [img('a0')]) } }
  const events = [u0, t1, a2]
  const nodes = [0, 1, 2]
  const proj: any = imageOffloadProjection

  const res1: Map<number, any> = proj.project(
    { type: 'image/offload', seq: 99, data: { targets: [{ seq: 0, imageIndexes: [0] }, { seq: 1, imageIndexes: [1] }] } },
    { nodes, events, baseSeq: 0, messages: new Map() },
  )
  const r1u0 = res1.get(0)
  const r1t1 = res1.get(1)
  const res2: Map<number, any> = proj.project(
    { type: 'image/offload', seq: 99, data: { targets: [{ seq: 0, imageIndexes: [1] }] } },
    { nodes, events, baseSeq: 0, messages: res1 },
  )
  const r2u0 = res2.get(0)
  emit(id, 1, 'projection_replay', {
    projType: proj.type,
    s1u0: [isOff(r1u0, 0), isOff(r1u0, 1)],
    s1t1: [isOff(r1t1, 0), isOff(r1t1, 1)],
    s2u0: [isOff(r2u0, 0), isOff(r2u0, 1)],
  })
  const ctx0 = { nodes, events, baseSeq: 0, messages: new Map() }
  emit(id, 2, 'projection_reject', {
    rejNull: tryMsg(() => proj.project({ type: 'image/offload', data: null }, ctx0)).includes('nonempty targets'),
    rejExtra: tryMsg(() => proj.project({ type: 'image/offload', data: { targets: [{ seq: 0, imageIndexes: [0] }], extra: true } }, ctx0)).includes('nonempty targets'),
    rejDup: tryMsg(() => proj.project({ type: 'image/offload', data: { targets: [{ seq: 0, imageIndexes: [0] }, { seq: 0, imageIndexes: [1] }] } }, ctx0)).includes('duplicate target seq 0'),
    rejDesc: tryMsg(() => proj.project({ type: 'image/offload', data: { targets: [{ seq: 0, imageIndexes: [1, 0] }] } }, ctx0)).includes('strictly increasing'),
    rejEq: tryMsg(() => proj.project({ type: 'image/offload', data: { targets: [{ seq: 0, imageIndexes: [0, 0] }] } }, ctx0)).includes('strictly increasing'),
    rejNegZero: tryMsg(() => proj.project({ type: 'image/offload', data: { targets: [{ seq: 0, imageIndexes: [-0] }] } }, ctx0)).includes('strictly increasing'),
    rejAsst: tryMsg(() => proj.project({ type: 'image/offload', data: { targets: [{ seq: 2, imageIndexes: [0] }] } }, ctx0)).includes('must be user/message'),
    rejShadow: tryMsg(() => proj.project({ type: 'image/offload', data: { targets: [{ seq: 0, imageIndexes: [0] }] } }, { nodes: [1], events, baseSeq: 0, messages: new Map() })).includes('not a current surface node'),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_offload_oldest_images_order_and_skip'
  const u0 = { type: 'user/message', seq: 0, data: msg('u0', [img('i0', true), img('i1')]) }
  const a1 = { type: 'assistant/message', seq: 1, data: { turn: 1, step: 1, message: msg('a1', [img('a0')]) } }
  const t2 = { type: 'tool/result', seq: 2, data: { turn: 1, step: 1, message: msg('t2', [img('t0'), img('t1')]) } }
  const state = { appends: [] as any[], derived: new Map<number, any>() }
  const nodes = [0, 1, 2]
  const sess = makeFakeSession([u0, a1, t2], nodes, state)
  const ok1 = offloadOldestImages(sess, nodes as any, 2)
  const tgs0 = state.appends[0].data.targets
  emit(id, 1, 'offload_oldest', {
    ok1,
    tLen: tgs0.length,
    first: [tgs0[0].seq, tgs0[0].imageIndexes[0]],
    second: [tgs0[1].seq, tgs0[1].imageIndexes[0]],
  })
  const ok2 = offloadOldestImages(sess, nodes as any, 5)
  const ok3 = offloadOldestImages(sess, nodes as any, 1)
  const tgs1 = state.appends[1].data.targets
  emit(id, 2, 'offload_exhaust', {
    ok2,
    ok3,
    totalAppends: state.appends.length,
    last: [tgs1[0].seq, tgs1[0].imageIndexes[0]],
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_plugin_apply_request_and_summary_error'
  const listeners = new Map<string, any>()
  const projs: any[] = []
  let nextCount = 0
  const ctx: any = {
    sessions: { registerMessageProjection: (p: any) => projs.push(p) },
    on: (evName: string, fn: any) => { listeners.set(evName, fn) },
  }
  plugin.apply(ctx)
  const next = () => { nextCount += 1; return 'delegated' }

  const state = { appends: [] as any[], derived: new Map<number, any>() }
  const u0 = { type: 'user/message', seq: 0, data: msg('u0', [img('i0'), img('i1'), img('i2')]) }
  const nodes = [0]
  const sess = makeFakeSession([u0], nodes, state)
  const agent = { session: sess }
  const sigOk = { aborted: false, throwIfAborted() {} }
  const sigAb = { aborted: true, throwIfAborted() { throw new Error('AbortError: aborted') } }
  const failOk = { code: IMAGE_OFFLOAD_REQUIRED_CODE, offloadImages: 1 }

  await listeners.get('agent/request-error')({ agent, failure: failOk, signal: sigOk }, next)
  const rAb = listeners.get('agent/request-error')({ agent, failure: failOk, signal: sigAb }, next)
  emit(id, 1, 'plugin_request_error', {
    pluginName: plugin.name,
    projRegistered: projs.length === 1 && projs[0].type === 'image/offload',
    reqAppends: state.appends.length,
    abortedDelegated: rAb === 'delegated',
  })

  const llmErr = new LlmError('over budget', IMAGE_OFFLOAD_REQUIRED_CODE, { offloadImages: 1 })
  const rSumOk = listeners.get('compaction/summary-error')({ session: sess, sourceEventSeqs: nodes, error: llmErr, signal: sigOk }, next)
  const rSumPlain = listeners.get('compaction/summary-error')({ session: sess, sourceEventSeqs: nodes, error: { message: 'boom', code: IMAGE_OFFLOAD_REQUIRED_CODE, failure: { offloadImages: 1 } }, signal: sigOk }, next)
  listeners.get('compaction/summary-error')({ session: sess, sourceEventSeqs: nodes, error: llmErr, signal: sigOk }, next)
  const rSumEx = listeners.get('compaction/summary-error')({ session: sess, sourceEventSeqs: nodes, error: llmErr, signal: sigOk }, next)
  const abErr = tryMsg(() => listeners.get('compaction/summary-error')({ session: sess, sourceEventSeqs: nodes, error: llmErr, signal: sigAb }, next))
  emit(id, 2, 'plugin_summary_error', {
    sumOk: rSumOk === true,
    sumExhaustedDelegated: rSumEx === 'delegated',
    sumPlainDelegated: rSumPlain === 'delegated',
    sumAbortThrew: abErr.includes('AbortError'),
    totalAppends: state.appends.length,
    nextCount,
  })
  console.log(`CASE_PASS|${id}`)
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
