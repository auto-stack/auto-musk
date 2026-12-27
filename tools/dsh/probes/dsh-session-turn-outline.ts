import { Context } from '@deepseek-ai/cordis'
import * as SessionTurnOutlinePlugin from '@deepseek-ai/dsh-session-turn-outline'
import { turnOutlineProjectionDefinition } from './rc/packages/session/session-turn-outline/src/projection.ts'

function emitTrace(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: caseId, step, op, ...fields }))
}

function makeEv(seq: number, type: string, data: any): any {
  return { type, seq, time: seq, data }
}

function promptEv(seq: number, blocks: any[], kind = 'user') {
  return makeEv(seq, 'user/message', { source: { kind }, content: blocks })
}

function asstEv(seq: number, blocks: any[]) {
  return makeEv(seq, 'assistant/message', { message: { content: blocks } })
}

async function case1PreviewClippingAndWhitespace() {
  const c = 'case_1_preview_clipping_and_whitespace'
  const def = turnOutlineProjectionDefinition
  let s = def.init()
  s = def.apply(s, makeEv(0, 'turn/start', { turn: 1 }))
  s = def.apply(s, promptEv(1, [
    { type: 'text', text: `  spaced\n\nprompt\t${'p'.repeat(80)}` },
    { type: 'text', text: 'never reached past the budget' },
  ]))
  s = def.apply(s, asstEv(2, [{ type: 'text', text: `answer ${'r'.repeat(200)}` }]))
  s = def.apply(s, makeEv(3, 'turn/end', { turn: 1 }))
  const e0 = def.wire.view(s)[0]
  emitTrace(c, 1, 'clipped_prompt_and_response', {
    prompt: e0.prompt,
    promptLen: e0.prompt.length,
    response: e0.response,
    responseLen: e0.response.length,
  })

  // Airy multi-block crosses raw 2*limit bound early -> ellipsis even though collapsed < 120
  const airy = Array.from({ length: 40 }, (_, idx) => ({ type: 'text', text: `w${idx}${' '.repeat(20)}` }))
  let s2 = def.apply(def.init(), makeEv(0, 'turn/start', { turn: 1 }))
  s2 = def.apply(s2, asstEv(1, [{ type: 'tool-call' }, ...airy]))
  emitTrace(c, 2, 'airy_bounded_draft', {
    draftStartsOk: s2.draft.startsWith('w0 w1 '),
    draftEndsEllipsis: s2.draft.endsWith('…'),
    draftLenLt120: s2.draft.length < 120,
    draft: s2.draft,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2SchemaAndSuperRefine() {
  const c = 'case_2_schema_and_super_refine'
  const def = turnOutlineProjectionDefinition
  const initSt = def.init()
  const okInit = def.stateSchema.safeParse(initSt).success
  const okStrict = def.stateSchema.safeParse({
    turns: [{ turn: 1, seq: 1, prompt: 'ok', response: 'done' }, { turn: 2, seq: 4, prompt: '', response: '' }],
    draft: '',
  }).success
  const badDup = def.stateSchema.safeParse({
    turns: [{ turn: 2, seq: 1, prompt: '', response: '' }, { turn: 2, seq: 4, prompt: '', response: '' }],
    draft: '',
  })
  const badExtra = def.stateSchema.safeParse({ ...initSt, extra: true }).success
  emitTrace(c, 1, 'state_validation', {
    okInit,
    okStrict,
    badDupOk: badDup.success,
    badDupHasMsg: !badDup.success && String(badDup.error).includes('strictly increasing'),
    badExtra,
  })

  const badPromptLen = def.wire.viewSchema.safeParse([{ turn: 1, seq: 0, prompt: 'x'.repeat(51), response: '' }]).success
  const okPromptLen = def.wire.viewSchema.safeParse([{ turn: 1, seq: 0, prompt: 'x'.repeat(50), response: '' }]).success
  emitTrace(c, 2, 'view_validation', {
    key: def.key,
    stateVersion: def.stateVersion,
    summary: def.wire.summary,
    badPromptLen,
    okPromptLen,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3TurnLifecycleAndGuards() {
  const c = 'case_3_turn_lifecycle_and_guards'
  const def = turnOutlineProjectionDefinition
  let s = def.init()
  s = def.apply(s, promptEv(0, [{ type: 'text', text: 'before turn' }]))
  s = def.apply(s, makeEv(1, 'turn/start', { turn: 1 }))
  s = def.apply(s, promptEv(2, [{ type: 'text', text: 'injected' }], 'test-injector'))
  s = def.apply(s, promptEv(3, [{ type: 'text', text: ' \t  ' }], 'user'))
  s = def.apply(s, promptEv(4, [{ type: 'text', text: 'first human' }], 'user'))
  s = def.apply(s, promptEv(5, [{ type: 'text', text: 'second steering' }], 'user'))
  s = def.apply(s, asstEv(6, [{ type: 'text', text: 'draft one' }]))
  s = def.apply(s, asstEv(7, [{ type: 'text', text: 'draft two' }]))
  s = def.apply(s, makeEv(8, 'turn/end', { turn: 1 }))
  emitTrace(c, 1, 'lifecycle_prompts_and_commit', {
    turns: def.wire.view(s),
    draftAfterEnd: s.draft,
  })

  // Regressive turn/start ignored; orphan draft cleared at turn/end
  const sameReg = def.apply(s, makeEv(9, 'turn/start', { turn: 1 })) === s
  const orphanEnd = def.apply({ turns: [], draft: 'orphan' } as any, makeEv(10, 'turn/end', { turn: 1 }))
  emitTrace(c, 2, 'order_guard_and_orphan_draft', {
    sameReg,
    orphanTurnsLen: orphanEnd.turns.length,
    orphanDraft: orphanEnd.draft,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4IdentityPreservation() {
  const c = 'case_4_identity_preservation'
  const def = turnOutlineProjectionDefinition
  const s0 = def.apply(def.init(), makeEv(0, 'turn/start', { turn: 1 }))
  const s1 = def.apply(s0, promptEv(1, [{ type: 'text', text: 'p' }]))
  const sDraft = def.apply(s1, asstEv(2, [{ type: 'text', text: 'hello' }]))
  const turnsSameOnDraft = sDraft.turns === s1.turns
  const sameOnRepeatDraft = def.apply(sDraft, asstEv(3, [{ type: 'text', text: 'hello' }])) === sDraft
  const sameOnBlankDraft = def.apply(sDraft, asstEv(4, [{ type: 'text', text: '   ' }])) === sDraft
  emitTrace(c, 1, 'draft_identity', {
    turnsSameOnDraft,
    sameOnRepeatDraft,
    sameOnBlankDraft,
  })

  const settled: any = { turns: [{ turn: 1, seq: 0, prompt: 'p', response: 'done' }], draft: 'done' }
  const recommitted = def.apply(settled, makeEv(5, 'turn/end', { turn: 1 }))
  const sameOnDraftlessEnd = def.apply(s1, makeEv(6, 'turn/end', { turn: 1 })) === s1
  emitTrace(c, 2, 'end_identity', {
    sameTurnsOnRecommit: recommitted.turns === settled.turns,
    draftCleared: recommitted.draft,
    sameOnDraftlessEnd,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case5PluginApplyRegistration() {
  const c = 'case_5_plugin_apply_registration'
  const registered: any[] = []
  const ctx = new Context()
  ctx.provide('sessionProjections' as any, {
    register: async (def: any) => { registered.push(def) },
  } as any)
  await SessionTurnOutlinePlugin.apply(ctx)
  emitTrace(c, 1, 'plugin_meta', {
    name: SessionTurnOutlinePlugin.name,
    inject: [...SessionTurnOutlinePlugin.inject],
    registeredCount: registered.length,
    registeredKey: registered[0]?.key ?? '',
  })
  emitTrace(c, 2, 'registered_def', {
    stateVersion: registered[0]?.stateVersion ?? 0,
    summary: registered[0]?.wire?.summary ?? true,
  })
  console.log(`CASE_PASS|${c}`)
}

async function main() {
  await case1PreviewClippingAndWhitespace()
  await case2SchemaAndSuperRefine()
  await case3TurnLifecycleAndGuards()
  await case4IdentityPreservation()
  await case5PluginApplyRegistration()
  console.log('ALL_SPEC_PASS|5')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
