import { Context } from './rc/vendor/cordis/src/index.ts'
import SystemPrompt, { renderPrompt } from './rc/packages/core/system-prompt/src/index.ts'
import { createScope } from './rc/packages/core/scope/src/index.ts'
import * as Persona from './rc/packages/preset/persona/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function setupCtx(personaPrefix: string, personaSuffix?: string): Promise<any> {
  const ctx = new Context() as any
  const cfg: Record<string, unknown> = { personaPrefix }
  if (personaSuffix !== undefined) cfg.personaSuffix = personaSuffix
  await ctx.plugin(SystemPrompt, cfg)
  return ctx
}

async function case1(): Promise<void> {
  const id = 'case_1_metadata_schema_and_unscoped_reject'
  const parsed = Persona.Config({ prefix: 'Hello' })
  let missingRejected = false
  try {
    Persona.Config({} as any)
  } catch {
    missingRejected = true
  }
  emit(id, 1, 'metadata_and_schema', {
    name: Persona.name,
    inject: Persona.inject,
    prefix_section: Persona.PERSONA_PREFIX_SECTION,
    suffix_section: Persona.PERSONA_SUFFIX_SECTION,
    parsed_defaults: {
      prefix: parsed.prefix,
      suffix: parsed.suffix,
      complete: parsed.complete,
      includeRuntimeContext: parsed.includeRuntimeContext,
    },
    missing_rejected: missingRejected,
  })

  const ctx = await setupCtx('deployment identity')
  let errMsg = ''
  try {
    await ctx.plugin(Persona, { prefix: 'composition identity' })
  } catch (e: unknown) {
    errMsg = e instanceof Error ? e.message : String(e)
  }
  emit(id, 2, 'unscoped_reject', {
    collided: errMsg.includes('"deployment:persona-prefix" is already registered'),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_scoped_shadow_interpolate_and_dispose'
  const ctx = await setupCtx('Deployment.', 'Global workspace.')
  ctx.systemPrompt.variable('cwd', () => '/local')
  ctx.systemPrompt.section({ name: 'guidance', order: 100, text: 'Use tools.' })
  const key = { agent: 'environment' }
  const scope = createScope(ctx, key)
  const fiber = await scope.ctx.plugin(Persona, { prefix: 'Preset.', suffix: 'Workspace {{cwd}}.' })
  const assembly = await ctx.systemPrompt.assemble({ scope: key })
  const suffixEntry = assembly.sections.find((s: any) => s.name === Persona.PERSONA_SUFFIX_SECTION)
  emit(id, 1, 'scoped_mounted', {
    suffix_raw: suffixEntry?.text ?? '',
    rendered_scoped: renderPrompt(assembly),
    global_has_default: renderPrompt(await ctx.systemPrompt.assemble()).includes('Global workspace.'),
  })
  await fiber.dispose()
  const restored = renderPrompt(await ctx.systemPrompt.assemble({ scope: key }))
  emit(id, 2, 'scoped_disposed', {
    has_deployment: restored.includes('Deployment.'),
    has_global_suffix: restored.includes('Global workspace.'),
    has_local_suffix: restored.includes('Workspace /local.'),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_complete_and_empty_shadow'
  const ctx = await setupCtx('deployment identity', 'Global workspace.')
  const k1 = { agent: 'complete-a' }
  const s1 = createScope(ctx, k1)
  ctx.systemPrompt.section({ name: 'global:extra', order: 100, text: 'global guidance' })
  await s1.ctx.plugin(Persona, { prefix: 'Only this.', suffix: 'dropped-suffix', complete: true })
  const a1 = await ctx.systemPrompt.assemble({ scope: k1 })
  emit(id, 1, 'complete_persona', {
    sections: a1.sections,
    rendered: renderPrompt(a1),
  })

  const k2 = { agent: 'empty-a' }
  const s2 = createScope(ctx, k2)
  await s2.ctx.plugin(Persona, { prefix: '' })
  const a2 = await ctx.systemPrompt.assemble({ scope: k2 })
  emit(id, 2, 'empty_shadow', {
    prefix_text: a2.sections.find((s: any) => s.name === Persona.PERSONA_PREFIX_SECTION)?.text ?? null,
    suffix_text: a2.sections.find((s: any) => s.name === Persona.PERSONA_SUFFIX_SECTION)?.text ?? null,
    global_prefix: (await ctx.systemPrompt.assemble()).sections.find((s: any) => s.name === Persona.PERSONA_PREFIX_SECTION)?.text ?? null,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_runtime_context_suppression_and_direct_apply'
  const ctx = await setupCtx('deployment identity')
  const k1 = { agent: 'suppress-a' }
  const s1 = createScope(ctx, k1)
  ctx.systemPrompt.context({ name: 'policy', order: 1, text: 'global policy' })
  const fib = await s1.ctx.plugin(Persona, { prefix: 'Only this.', includeRuntimeContext: false })
  const sup = await ctx.systemPrompt.assemble({ scope: k1 })
  const glob = await ctx.systemPrompt.assemble()
  await fib.dispose()
  const after = await ctx.systemPrompt.assemble({ scope: k1 })
  emit(id, 1, 'suppress_lifecycle', {
    suppressed_count: sup.contexts.length,
    global_count: glob.contexts.length,
    restored_count: after.contexts.length,
  })

  const k2 = { agent: 'direct-a' }
  const s2 = createScope(ctx, k2)
  await ctx.plugin(Object.assign((inner: any) => {
    Persona.apply(createScope(inner, k2).ctx, { prefix: 'Scoped identity.' })
  }, { inject: ['systemPrompt'] }))
  const directAsm = await ctx.systemPrompt.assemble({ scope: k2 })
  emit(id, 2, 'direct_apply_defaults', {
    context_count: directAsm.contexts.length,
    suffix_text: directAsm.sections.find((s: any) => s.name === Persona.PERSONA_SUFFIX_SECTION)?.text ?? null,
  })
  void s2
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

void main()
