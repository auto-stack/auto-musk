import assert from 'node:assert/strict'
import { Context } from '@deepseek-ai/cordis'
import { createScope, scopeOf } from '@deepseek-ai/dsh-scope'
import type { Scope, ScopeKey } from '@deepseek-ai/dsh-scope'
import SystemPrompt, {
  joinContextSections,
  PERSONA_PREFIX_SECTION,
  PERSONA_SUFFIX_SECTION,
  renderContextSections,
  renderContextSnapshot,
  renderPrompt,
  TOOL_ORDER_REST,
} from '@deepseek-ai/dsh-system-prompt'
import type { Config, PromptAssembly } from '@deepseek-ai/dsh-system-prompt'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function errMsg(fn: () => unknown): string {
  try {
    fn()
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
  assert.fail('expected call to throw')
}

async function asyncErrMsg(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn()
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
  assert.fail('expected promise to reject')
}

async function mount(config: Config = {}): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(SystemPrompt, config)
  return ctx
}

async function mintScope(ctx: Context, name: string): Promise<Scope> {
  let scope!: Scope
  await ctx.plugin(Object.assign((inner: Context) => { scope = createScope(inner, { name }) }, { inject: ['systemPrompt'] }))
  return scope
}

function scopeKeyOf(scope: Scope): ScopeKey {
  return scopeOf(scope.ctx)!
}

function tool(name: string, description = name, parameters: Record<string, unknown> = { type: 'object' }) {
  return { name, description, parameters }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_builtin_sections_orders_and_interpolation'
  const ctx = await mount({ personaPrefix: 'Hello {{name}}.', personaSuffix: 'Bye!' })
  ctx.systemPrompt.variable('name', () => 'World')
  const asm = await ctx.systemPrompt.assemble()
  const noId = await mount({ includeHarnessIdentity: false })
  const noIdAsm = await noId.systemPrompt.assemble()
  trace(c, 1, 'builtin_sections_and_orders', {
    prefixName: PERSONA_PREFIX_SECTION,
    suffixName: PERSONA_SUFFIX_SECTION,
    ordIdentity: ctx.systemPrompt.getSectionOrder('HARNESS_IDENTITY'),
    ordPrefix: ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX'),
    ordBash: ctx.systemPrompt.getSectionOrder('TOOL_BASH'),
    ordSuffix: ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_SUFFIX'),
    ordWorkdir: ctx.systemPrompt.getContextOrder('WORKING_DIRECTORY'),
    ordWeb: ctx.systemPrompt.getContextOrder('WEB_SURFACE'),
    rendered: renderPrompt(asm),
    noIdPrompt: renderPrompt(noIdAsm),
  })

  const emptyAsm: PromptAssembly = { sections: [], contexts: [], variables: {}, tools: [] }
  const secLit: PromptAssembly = {
    sections: [{ name: 'lit', text: '{{bad}}', interpolate: false }],
    contexts: [
      { name: 'c1', text: 'val={{x}}' },
      { name: 'c2', text: '{{raw}}', interpolate: false },
      { name: 'empty', text: '' },
    ],
    variables: { x: '{{sneaky}}' },
    tools: [],
  }
  const snapSections = renderContextSections(secLit)
  const snapText = renderContextSnapshot(secLit)
  const joinedEmpty = joinContextSections([])
  const loneMsg = renderPrompt({ sections: [{ name: 's', text: 'a {{ b' }], contexts: [], variables: {}, tools: [] })
  const malSpace = errMsg(() => renderPrompt({ sections: [{ name: 's', text: '{{ bad }}' }], contexts: [], variables: {}, tools: [] }))
  const malBrace = errMsg(() => renderPrompt({ sections: [{ name: 's', text: '{{a {b} }}' }], contexts: [], variables: {}, tools: [] }))
  const unkNone = errMsg(() => renderPrompt({ sections: [{ name: 's', text: '{{missing}}' }], contexts: [], variables: {}, tools: [] }))
  const unkProto = errMsg(() => renderPrompt({ sections: [{ name: 's', text: '{{constructor}}' }], contexts: [], variables: { ok: '1' }, tools: [] }))
  const undefErr = errMsg(() => renderPrompt({ sections: [{ name: 's', text: '{{empty}}' }], contexts: [], variables: { empty: undefined }, tools: [] }))
  const ctxErr = errMsg(() => renderContextSections({ sections: [], contexts: [{ name: 'badctx', text: '{{nope}}' }], variables: {}, tools: [] }))
  const ctorVar = renderPrompt({ sections: [{ name: 's', text: '{{constructor}}' }], contexts: [], variables: { constructor: 'safe' }, tools: [] })
  trace(c, 2, 'interpolation_and_context_rendering', {
    emptySnap: renderContextSnapshot(emptyAsm),
    joinedEmpty,
    litPrompt: renderPrompt(secLit),
    snapNames: snapSections.map(s => s.name),
    snapTexts: snapSections.map(s => s.text),
    snapHasHeader: snapText.startsWith('Current runtime context. This snapshot supersedes earlier runtime-context snapshots.\n\n'),
    loneMsg,
    malSpaceHasMalformed: malSpace.includes('malformed prompt variable reference "{{ bad }}"'),
    malBraceHasEllipsis: malBrace.includes('…'),
    unkNoneHasNone: unkNone.includes('registered variables: (none)'),
    unkProtoHasUnknown: unkProto.includes('unknown prompt variable "{{constructor}}"') && unkProto.includes('registered variables: ok'),
    undefHasNoValue: undefErr.includes('has no value for this assembly (section "s")'),
    ctxErrAttributed: ctxErr.includes('context "badctx"'),
    ctorVar,
  })
  casePass(c)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_registry_lifecycle_rollback_and_waterfall'
  const ctx = await mount({ includeHarnessIdentity: false })
  ctx.systemPrompt.section({ name: 'zeta', order: 10, text: 'Z' })
  ctx.systemPrompt.section({ name: 'alpha', order: 10, text: 'A' })
  const dupSec = errMsg(() => ctx.systemPrompt.section({ name: 'alpha', order: 10, text: 'dup' }))
  const nanSec = errMsg(() => ctx.systemPrompt.section({ name: 'nan', order: Number.NaN, text: 'bad' }))
  const dupCtx = errMsg(() => {
    ctx.systemPrompt.context({ name: 'c0', order: 1, text: 'ok' })
    ctx.systemPrompt.context({ name: 'c0', order: 1, text: 'dup' })
  })
  const badVar = errMsg(() => ctx.systemPrompt.variable('BadName', () => 'x'))
  let changes = 0
  const off = ctx.on('system-prompt/change', () => { changes += 1 })
  const rem = ctx.systemPrompt.section({ name: 'temp', order: 20, text: 'T' })
  const asm1 = await ctx.systemPrompt.assemble()
  const names1 = asm1.sections.filter(s => s.text.length > 0).map(s => s.name)
  rem()
  const asm2 = await ctx.systemPrompt.assemble()
  const names2 = asm2.sections.filter(s => s.text.length > 0).map(s => s.name)
  off()
  let failNext = true
  ctx.on('system-prompt/change', () => {
    if (failNext) {
      failNext = false
      throw new Error('boom change')
    }
  })
  const rollbackErr = errMsg(() => ctx.systemPrompt.section({ name: 'rolled', order: 30, text: 'R' }))
  ctx.systemPrompt.section({ name: 'rolled', order: 30, text: 'R2' })
  const asm3 = await ctx.systemPrompt.assemble()
  trace(c, 1, 'registry_order_and_rollback', {
    dupSecHasAgentCtx: dupSec.includes('agent.ctx'),
    nanSecHasFinite: nanSec.includes('finite number'),
    dupCtxHasAgentCtx: dupCtx.includes('agent.ctx'),
    badVarHasInvalid: badVar.includes('invalid prompt variable name'),
    changes,
    names1,
    names2,
    rollbackErr,
    reRegisteredOk: asm3.sections.some(s => s.name === 'rolled' && s.text === 'R2'),
  })

  const ctx2 = await mount({ includeHarnessIdentity: false })
  ctx2.systemPrompt.section({ name: 'base', order: 1, text: 'base' })
  ctx2.systemPrompt.section({ name: 'only', order: 2, text: 'COMPLETE', complete: true })
  ctx2.on('system-prompt/assemble', async (assembly, _context, next) => {
    const res = await next()
    return {
      ...res,
      sections: [...res.sections, { name: 'injected', text: 'bad' }],
      variables: { ...res.variables, extra: 'v' },
    }
  })
  const compAsm = await ctx2.systemPrompt.assemble()
  ctx2.systemPrompt.section({ name: 'only2', order: 3, text: 'DUP', complete: true })
  const multiCompErr = await asyncErrMsg(() => ctx2.systemPrompt.assemble())
  const ctx3 = await mount({ includeHarnessIdentity: false })
  ctx3.systemPrompt.section({ name: 'base', order: 1, text: 'base' })
  ctx3.on('system-prompt/assemble', async () => ({ sections: [{ name: 'sc', text: 'short' }], contexts: [], variables: {} }))
  const scAsm = await ctx3.systemPrompt.assemble()
  trace(c, 2, 'waterfall_complete_and_short_circuit', {
    compSectionNames: compAsm.sections.map(s => s.name),
    compSectionTexts: compAsm.sections.map(s => s.text),
    compExtraVar: compAsm.variables.extra,
    multiCompErrHasBoth: multiCompErr.includes('"only"') && multiCompErr.includes('"only2"'),
    scPrompt: renderPrompt(scAsm),
  })
  casePass(c)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_tool_order_validation_and_restriction'
  const ctx = await mount({ includeHarnessIdentity: false })
  ctx.systemPrompt.tools(() => ({ schemas: [tool('dup', 'first'), tool('anchor'), tool('dup', 'second')] }))
  const stableAsm = await ctx.systemPrompt.assemble()
  const ctxOrd = await mount({ includeHarnessIdentity: false, toolOrder: ['todo_write', TOOL_ORDER_REST, 'bash'] })
  ctxOrd.systemPrompt.tools(() => ({ schemas: [tool('bash'), tool('echo_b'), tool('todo_write'), tool('echo_a')] }))
  ctxOrd.on('system-prompt/assemble', async (_a, _c, next) => ({ ...await next(), tools: [tool('tamper')] }))
  const ordAsm = await ctxOrd.systemPrompt.assemble()
  trace(c, 1, 'tool_order_stable_and_configured', {
    restConst: TOOL_ORDER_REST,
    stableDescs: stableAsm.tools.map(t => t.description),
    configuredNames: ordAsm.tools.map(t => t.name),
  })

  const ctxRes = await mount({ includeHarnessIdentity: false, toolOrder: ['bash', TOOL_ORDER_REST] })
  ctxRes.systemPrompt.tools(() => ({ schemas: [tool('read')], knownNames: ['read', 'bash'] }))
  const resAsm = await ctxRes.systemPrompt.assemble()
  const ctxUnk = await mount({ includeHarnessIdentity: false, toolOrder: ['ghost', TOOL_ORDER_REST, 'wraith'] })
  ctxUnk.systemPrompt.tools(() => ({ schemas: [tool('bash'), tool('todo_write')] }))
  const unkErr = await asyncErrMsg(() => ctxUnk.systemPrompt.assemble())
  const ctxOne = await mount({ includeHarnessIdentity: false, toolOrder: ['ghost', TOOL_ORDER_REST] })
  const oneErr = await asyncErrMsg(() => ctxOne.systemPrompt.assemble())
  const ctxReserved = await mount({ includeHarnessIdentity: false })
  ctxReserved.systemPrompt.tools(() => ({ schemas: [tool(TOOL_ORDER_REST)] }))
  const reservedErr = await asyncErrMsg(() => ctxReserved.systemPrompt.assemble())
  const emptyErr = await asyncErrMsg(() => new Context().plugin(SystemPrompt, { toolOrder: [] }))
  const dupErr = await asyncErrMsg(() => new Context().plugin(SystemPrompt, { toolOrder: ['bash', 'bash', TOOL_ORDER_REST] }))
  trace(c, 2, 'tool_order_errors_and_restrictions', {
    restrictedNames: resAsm.tools.map(t => t.name),
    unkErr,
    oneErr,
    reservedErr,
    emptyErrHasRest: emptyErr.includes(`must contain the "${TOOL_ORDER_REST}" rest entry`),
    dupErrHasOnce: dupErr.includes('more than once'),
  })
  casePass(c)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_scoped_shadowing_suppression_and_refresh'
  const ctx = await mount({ includeHarnessIdentity: false, personaPrefix: 'Global {{mode}}.' })
  const scope = await mintScope(ctx, 'child')
  const key = scopeKeyOf(scope)
  let globalEval = 0
  let scopedEval = 0
  ctx.systemPrompt.section({ name: 'shared', order: 1, text: () => { globalEval += 1; return 'g' } })
  scope.ctx.systemPrompt.section({ name: 'shared', order: 1, text: () => { scopedEval += 1; return 's' } })
  ctx.systemPrompt.variable('mode', () => 'normal')
  scope.ctx.systemPrompt.variable('mode', () => 'strict')
  ctx.systemPrompt.tools(() => ({ schemas: [tool('g_tool')] }))
  scope.ctx.systemPrompt.tools(() => ({ schemas: [tool('s_tool')] }))
  scope.ctx.on('system-prompt/assemble', async (_a, _c, next) => {
    const r = await next()
    return { ...r, sections: [...r.sections, { name: 'listener:extra', text: 'extra' }] }
  })
  const scopedAsm = await ctx.systemPrompt.assemble({ scope: key })
  const globalAsm = await ctx.systemPrompt.assemble()
  trace(c, 1, 'scoped_shadowing_and_dispatch', {
    globalEval,
    scopedEval,
    scopedShared: scopedAsm.sections.find(s => s.name === 'shared')?.text,
    scopedPromptHasStrict: renderPrompt(scopedAsm).includes('Global strict.'),
    globalPromptHasNormal: renderPrompt(globalAsm).includes('Global normal.'),
    scopedTools: scopedAsm.tools.map(t => t.name),
    globalTools: globalAsm.tools.map(t => t.name),
    scopedHasExtra: scopedAsm.sections.some(s => s.name === 'listener:extra'),
    globalHasExtra: globalAsm.sections.some(s => s.name === 'listener:extra'),
  })

  const ctx2 = await mount({ includeHarnessIdentity: false })
  let reqText = 'before'
  ctx2.systemPrompt.context({ name: 'opt', order: 10, text: 'optional' })
  ctx2.systemPrompt.context({ name: 'req', order: 5, required: true, text: () => reqText })
  ctx2.on('system-prompt/assemble', async (_a, _c, next) => {
    const r = await next()
    return { ...r, contexts: [...r.contexts, { name: 'wf', text: 'wf-added' }] }
  })
  const accepted = await ctx2.systemPrompt.assemble()
  reqText = 'after'
  const refreshedUnsuppressed = ctx2.systemPrompt.refreshContext(accepted)
  const unsup = ctx2.systemPrompt.suppressRuntimeContext()
  const supAsm = await ctx2.systemPrompt.assemble()
  const refreshedSuppressed = ctx2.systemPrompt.refreshContext(accepted)
  const restoredReq = ctx2.systemPrompt.refreshContext({ ...accepted, contexts: [{ name: 'opt', text: 'old' }] })
  unsup()
  trace(c, 2, 'suppression_and_refresh_context', {
    acceptedNames: accepted.contexts.map(x => x.name),
    refreshedUnsuppressedNames: refreshedUnsuppressed.contexts.map(x => x.name),
    refreshedUnsuppressedReq: refreshedUnsuppressed.contexts.find(x => x.name === 'req')?.text,
    supAsmNames: supAsm.contexts.map(x => x.name),
    refreshedSuppressedNames: refreshedSuppressed.contexts.map(x => x.name),
    restoredReqNames: restoredReq.contexts.map(x => x.name),
    restoredReqText: restoredReq.contexts.find(x => x.name === 'req')?.text,
  })
  casePass(c)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  rawStdoutLog('ALL_SPEC_PASS|4')
}

await main()
