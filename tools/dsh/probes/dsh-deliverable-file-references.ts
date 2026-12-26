import { Context } from './rc/vendor/cordis/src/index.ts'
import SystemPrompt from './rc/packages/core/system-prompt/src/index.ts'
import * as DeliverableRefs from './rc/packages/deliverables/deliverable-file-references/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function setupCtx(): Promise<any> {
  const ctx = new Context() as any
  await ctx.plugin(SystemPrompt, { personaPrefix: '' })
  return ctx
}

async function case1(): Promise<void> {
  const id = 'case_1_metadata_and_inject'
  emit(id, 1, 'metadata', {
    plugin_name: DeliverableRefs.name,
    inject: DeliverableRefs.inject,
  })
  const ctx = await setupCtx()
  emit(id, 2, 'section_order_lookup', {
    order_value: ctx.systemPrompt.getSectionOrder('DELIVERABLE_FILE_REFERENCES'),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_mount_and_section'
  const ctx = await setupCtx()
  const mounted = ctx.plugin({
    name: DeliverableRefs.name,
    apply: DeliverableRefs.apply,
    inject: DeliverableRefs.inject,
  })
  await mounted.await()
  const assembled = await ctx.systemPrompt.assemble()
  const secs = assembled.sections
  const sec = secs.find((entry: any) => entry.name === 'ui:deliverable-file-references')
  emit(id, 1, 'section_presence', {
    found: sec !== undefined && sec !== null,
    section_count: secs.length,
    section_name: sec?.name,
  })
  const text = sec?.text ?? ''
  emit(id, 2, 'section_text', {
    text,
    text_len: text.length,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_section_ordering'
  const ctx = await setupCtx()
  ctx.systemPrompt.section({ name: 'probe:before', order: 8999, text: 'before' })
  ctx.systemPrompt.section({ name: 'probe:after', order: 9001, text: 'after' })
  const orderKeys: string[] = []
  const spySp = {
    section: (entry: any) => ctx.systemPrompt.section(entry),
    getSectionOrder: (key: any) => {
      orderKeys.push(key)
      return ctx.systemPrompt.getSectionOrder(key)
    },
  }
  DeliverableRefs.apply({ systemPrompt: spySp } as any)
  emit(id, 1, 'order_key_requested', { order_keys: orderKeys })
  const assembled = await ctx.systemPrompt.assemble()
  emit(id, 2, 'ordered_names', {
    names: assembled.sections.map((s: any) => s.name),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_dispose_unmounts_section'
  const ctx = await setupCtx()
  const mounted = ctx.plugin({
    name: DeliverableRefs.name,
    apply: DeliverableRefs.apply,
    inject: DeliverableRefs.inject,
  })
  await mounted.await()
  const before = (await ctx.systemPrompt.assemble()).sections
  emit(id, 1, 'before_dispose', {
    before_present: before.some((e: any) => e.name === 'ui:deliverable-file-references'),
    before_names: before.map((e: any) => e.name),
  })
  await mounted.dispose()
  const after = (await ctx.systemPrompt.assemble()).sections
  emit(id, 2, 'after_dispose', {
    after_present: after.some((e: any) => e.name === 'ui:deliverable-file-references'),
    after_names: after.map((e: any) => e.name),
  })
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
