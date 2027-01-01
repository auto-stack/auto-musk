import { imageOffloadProjection } from './rc/packages/compaction/compaction-image-offload/src/projection.ts'
import { createUserMessage } from './rc/packages/llm/llm/src/index.ts'
import { MESSAGE_PROJECTION_EVENT_TYPES } from './rc/packages/core/session/src/known-event-types.ts'
import { currentSessionMessageProjections } from './rc/packages/session/session-format-catalog/src/message-projections.ts'

function emit(case_id: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: case_id, step, op, ...payload }))
}

function tryMsg(fn: () => unknown): string {
  try {
    fn()
    return 'ok'
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

function msg(id: string, content: any[]): any {
  return { id, role: 'user', content }
}

function txt(text: string): any {
  return { type: 'text', text }
}

function img(tag: string): any {
  return { type: 'image', tag }
}

function case1(): void {
  const id = 'case_1_catalog_membership_and_identity'
  const first = currentSessionMessageProjections
  const second = currentSessionMessageProjections
  const types = first.map((p) => p.type).sort()
  const expected = [...MESSAGE_PROJECTION_EVENT_TYPES].sort()
  emit(id, 1, 'catalog_identity', {
    isArray: Array.isArray(first),
    length: first.length,
    isFrozen: Object.isFrozen(first),
    singletonSame: first === second,
    firstMatchesImageOffload: first[0] === imageOffloadProjection,
    types,
    expectedTypes: expected,
    typesMatch: JSON.stringify(types) === JSON.stringify(expected),
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_project_valid_user_message_image_offload'
  const proj: any = currentSessionMessageProjections[0]
  const events = [
    {
      type: 'user/message',
      seq: 0,
      time: 0,
      data: msg('u0', [txt('hi'), img('a'), img('b')]),
    },
  ]
  const res: Map<number, any> = proj.project(
    {
      type: 'image/offload',
      seq: 1,
      time: 0,
      data: { targets: [{ seq: 0, imageIndexes: [0] }] },
    },
    { nodes: [0], events, baseSeq: 0, messages: new Map() },
  )
  const projected = res.get(0)
  emit(id, 1, 'project_valid', {
    projType: proj.type,
    hasSeq0: res.has(0),
    contentLen: projected.content.length,
    textType: projected.content[0].type,
    textVal: projected.content[0].text,
    img0Offloaded: projected.content[1].offloaded === true,
    img1Offloaded: projected.content[2].offloaded === true,
    frozen: Object.isFrozen(projected) && Object.isFrozen(projected.content) && Object.isFrozen(projected.content[1]),
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_project_rejects_missing_image_and_duplicate_target'
  const proj: any = currentSessionMessageProjections[0]
  const textOnly = createUserMessage({
    content: [{ type: 'text', text: 'no image' }],
    source: { kind: 'user' },
  })
  const ctxMissing = {
    nodes: [0],
    events: [{ type: 'user/message', seq: 0, time: 0, data: textOnly }],
    baseSeq: 0,
    messages: new Map(),
  }
  const missingErr = tryMsg(() =>
    proj.project(
      {
        type: 'image/offload',
        seq: 1,
        time: 0,
        data: { targets: [{ seq: 0, imageIndexes: [0] }] },
      },
      ctxMissing,
    ),
  )
  const ctxDup = {
    nodes: [0],
    events: [{ type: 'user/message', seq: 0, time: 0, data: msg('u0', [img('a'), img('b')]) }],
    baseSeq: 0,
    messages: new Map(),
  }
  const dupErr = tryMsg(() =>
    proj.project(
      {
        type: 'image/offload',
        seq: 1,
        time: 0,
        data: {
          targets: [
            { seq: 0, imageIndexes: [0] },
            { seq: 0, imageIndexes: [1] },
          ],
        },
      },
      ctxDup,
    ),
  )
  emit(id, 1, 'project_rejects', {
    missingErr,
    dupErr,
  })
  console.log(`CASE_PASS|${id}`)
}

function main(): void {
  case1()
  case2()
  case3()
  console.log('ALL_SPEC_PASS|3')
}

main()
