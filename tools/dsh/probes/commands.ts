import { Context } from '@deepseek-ai/cordis'
import { createScope } from '@deepseek-ai/dsh-scope'
import { AttachmentStore } from '@deepseek-ai/dsh-attachment'
import type {
  FileAttachmentRef,
  ImageAttachmentLimits,
  ImageAttachmentRef,
  SaveImageAttachment,
  StoredImageAttachment,
} from '@deepseek-ai/dsh-attachment'
import {
  CommandDefinitionId,
  CommandId,
  CommandRuntime,
  parseCommand,
} from '@deepseek-ai/dsh-commands'
import type { CommandDescriptor, CommandInvocation } from '@deepseek-ai/dsh-commands'
import {
  builtinCommandName,
  builtinCommandTokens,
  resolveCommand,
} from '@deepseek-ai/dsh-commands/builtin'
import type { SessionSeq } from '@deepseek-ai/dsh-session'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function makeFakeAgent(sessionEvents: Array<{ type: string; data: unknown }>) {
  const session = {
    append(type: string, data: unknown) {
      sessionEvents.push({ type, data })
      return { seq: sessionEvents.length - 1, type, data }
    },
  }
  return { id: 'agent-1', session } as never
}

function makeFakeAgentWithId(id: string, sessionEvents: Array<{ type: string; data: unknown }>) {
  const session = {
    append(type: string, data: unknown) {
      sessionEvents.push({ type, data })
      return { seq: sessionEvents.length - 1, type, data }
    },
  }
  return { id, session } as never
}

function errNameAndMsg(err: unknown): string {
  if (err instanceof Error) return `${err.name}:${err.message}`
  return `non-error:${String(err)}`
}

class MemoryAttachmentStore extends AttachmentStore {
  readonly imageLimits: ImageAttachmentLimits = {
    mediaTypes: ['image/png', 'image/jpeg'],
    maxImageBytes: 100,
    maxMessageImageBytes: 100,
    maxImagesPerMessage: 2,
  }
  readonly savedCount = { n: 0 }
  failNext: Error | undefined = undefined

  async validateImage(_input: SaveImageAttachment): Promise<void> {}

  async saveImage(input: SaveImageAttachment): Promise<ImageAttachmentRef> {
    if (this.failNext !== undefined) {
      const e = this.failNext
      this.failNext = undefined
      throw e
    }
    this.savedCount.n += 1
    return {
      id: `img-${this.savedCount.n}` as ImageAttachmentRef['id'],
      mediaType: input.mediaType,
      bytes: input.data.byteLength,
      width: 1,
      height: 1,
      ...(input.name === undefined ? {} : { name: input.name }),
    }
  }

  async readImage(_ref: ImageAttachmentRef): Promise<StoredImageAttachment> {
    throw new Error('unused')
  }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_brand_builtin_and_parse'
  const defId = CommandDefinitionId('@deepseek-ai/dsh-command-goal')
  const cid = CommandId('cmd-1')
  const tokens = builtinCommandTokens
  const descs: CommandDescriptor[] = [
    { definitionId: CommandDefinitionId('@deepseek-ai/dsh-command-goal'), name: 'mygoal', description: 'Goal' },
    { name: '目标', description: 'Custom override' },
    { definitionId: CommandDefinitionId('@deepseek-ai/dsh-plan-mode'), name: 'plan', description: 'Plan' },
  ]
  const exactWin = resolveCommand('目标', descs)
  const zhPlan = resolveCommand('计划', descs)
  const enGoal = resolveCommand('goal', descs)
  const missing = resolveCommand('nope', descs)
  trace(c, 1, 'brands_and_builtin_resolution', {
    defId,
    cid,
    zhGoalToken: tokens.zh.goal,
    builtinPlan: builtinCommandName(descs[2]!) ?? null,
    builtinCustom: builtinCommandName(descs[1]!) ?? null,
    exactWinName: exactWin?.name ?? null,
    exactWinIsBuiltin: exactWin ? (builtinCommandName(exactWin) ?? null) : null,
    zhPlanName: zhPlan?.name ?? null,
    enGoalName: enGoal?.name ?? null,
    missingUndef: missing === undefined,
  })

  const good = ['/goal', '/goal  hello\tworld', '/a_b-2\nline', '/z\r\n']
  const bad = ['goal', ' /goal', '/', '/Goal', '/goal/path', '/goal🔥']
  trace(c, 2, 'parse_command_matrix', {
    good: good.map(line => parseCommand(line) ?? null),
    badAllUndef: bad.every(line => parseCommand(line) === undefined),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_registry_scoping_and_observers'
  const ctx = new Context()
  const warnings: string[] = []
  ctx.logger.exporter({
    export(record: { type: string; args: unknown[] }) {
      if (record.type === 'warn') warnings.push(String(record.args[0] ?? ''))
    },
  })
  const runtime = new CommandRuntime(ctx)
  let changes = 0
  ctx.on('commands/change', () => {
    changes += 1
    throw new Error('sync boom')
  })
  ctx.on('commands/change', async () => {
    throw new Error('async boom')
  })
  const disposeZ = runtime.register({
    name: 'zeta',
    description: 'Global zeta',
    input: { hint: 'args', attachments: false },
    handler: () => ({ kind: 'success', text: 'g-zeta' }),
  })
  const disposeA = runtime.register({
    name: 'alpha',
    description: 'Global alpha',
    input: { hint: 'more', attachments: true },
    handler: () => ({ kind: 'success', text: 'g-alpha' }),
  })
  let dupErr = ''
  try {
    runtime.register({
      name: 'alpha',
      description: 'Dup alpha',
      handler: () => ({ kind: 'success' }),
    })
  } catch (e) {
    dupErr = (e as Error).message
  }
  const evA: Array<{ type: string; data: unknown }> = []
  const evB: Array<{ type: string; data: unknown }> = []
  const agentA = makeFakeAgentWithId('a', evA)
  const agentB = makeFakeAgentWithId('b', evB)
  const scopeA = createScope(ctx, agentA)
  const disposeShadow = scopeA.ctx.commands.register({
    name: 'alpha',
    description: 'Scoped alpha',
    handler: () => ({ kind: 'success', text: 's-alpha' }),
  })
  const beforeDisposeList = runtime.list(agentA).map(d => ({
    name: d.name,
    desc: d.description,
    hasAtt: d.input?.attachments === true,
  }))
  const otherList = runtime.list(agentB).map(d => d.description)
  await Promise.resolve()
  trace(c, 1, 'scoping_sort_and_dup', {
    beforeDisposeList,
    otherList,
    hasDupMsg: dupErr.includes('already registered'),
    changesBeforeDispose: changes,
  })

  let badRegErr = ''
  try {
    runtime.register({
      name: 'Bad',
      description: 'bad',
      handler: () => ({ kind: 'success' }),
    })
  } catch (e) {
    badRegErr = errNameAndMsg(e)
  }
  let badHintErr = ''
  try {
    runtime.register({
      name: 'ok',
      description: 'ok',
      input: { hint: '   ' },
      handler: () => ({ kind: 'success' }),
    })
  } catch (e) {
    badHintErr = errNameAndMsg(e)
  }
  disposeShadow()
  disposeZ()
  disposeA()
  await Promise.resolve()
  await Promise.resolve()
  trace(c, 2, 'disposal_validation_and_warnings', {
    afterDisposeLen: runtime.list(agentB).length,
    findMissingUndef: runtime.find(agentB, 'zeta') === undefined,
    badRegErr,
    badHintErr,
    warnCountPositive: warnings.length > 0,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_execute_lifecycle_abort_and_errors'
  const ctx = new Context()
  const runtime = new CommandRuntime(ctx)
  const events: Array<{ type: string; data: Record<string, unknown> }> = []
  const agent = makeFakeAgent(events)
  runtime.register({
    name: 'echo',
    description: 'Echo args',
    handler: (inv: CommandInvocation) => ({
      kind: 'success',
      text: `echo:${inv.rawInput}`,
      sourceEventSeq: 3 as SessionSeq,
    }),
  })
  runtime.register({
    name: 'secret',
    description: 'No input log',
    recordInput: false,
    handler: () => ({ kind: 'success', text: 'hidden' }),
  })
  runtime.register({
    name: 'boom',
    description: 'Throws',
    handler: async () => Promise.reject('raw-fail'),
  })
  runtime.register({
    name: 'slow',
    description: 'Hangs',
    handler: () => new Promise(() => {}),
  })
  const ac0 = new AbortController()
  const miss = await runtime.execute(agent, 'plain text', [], ac0.signal)
  const unknown = await runtime.execute(agent, '/missing', [], ac0.signal)
  const r1 = await runtime.execute(agent, '/echo  hi', [], ac0.signal)
  const r2 = await runtime.execute(agent, '/secret  pw', [], ac0.signal)
  trace(c, 1, 'lifecycle_and_record_input', {
    missUndef: miss === undefined,
    unknownUndef: unknown === undefined,
    eventCount: events.length,
    evTypes: events.map(e => e.type),
    r1HasArgs: events[0]?.data.args === '  hi',
    r1Result: r1?.result,
    r2OmitsArgs: !('args' in (events[2]?.data ?? {})),
    r2Result: r2?.result,
    distinctIds: r1?.commandId !== r2?.commandId,
  })

  let boomErr = ''
  try {
    await runtime.execute(agent, '/boom', [], ac0.signal)
  } catch (e) {
    boomErr = errNameAndMsg(e)
  }
  const ac1 = new AbortController()
  const pSlow = runtime.execute(agent, '/slow', [], ac1.signal)
  ac1.abort(new Error('stopped'))
  let abortErr = ''
  try {
    await pSlow
  } catch (e) {
    abortErr = errNameAndMsg(e)
  }
  trace(c, 2, 'throw_and_abort_settlement', {
    boomErr,
    abortErr,
    lastDoneKind: events[events.length - 1]?.data.kind,
    lastDoneText: events[events.length - 1]?.data.text,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_command_attachments_and_receipts'
  const ctx = new Context()
  const runtime = new CommandRuntime(ctx)
  const events: Array<{ type: string; data: Record<string, unknown> }> = []
  const agent = makeFakeAgent(events)
  runtime.register({
    name: 'plain',
    description: 'No attachments',
    handler: () => ({ kind: 'success' }),
  })
  runtime.register({
    name: 'upload',
    description: 'Accepts attachments',
    input: { hint: 'files', attachments: true },
    handler: (inv: CommandInvocation) => ({
      kind: 'success',
      text: inv.attachments.map(a => a.type === 'image' ? `img:${a.attachment.id}` : `file:${a.attachment.id}`).join(','),
    }),
  })
  const ac = new AbortController()
  const rNoAccept = await runtime.execute(
    agent,
    '/plain',
    [{ type: 'file', receiptId: 'rec-1' }],
    ac.signal,
  )
  const rNoStore = await runtime.execute(
    agent,
    '/upload',
    [{ type: 'file', receiptId: 'rec-1' }],
    ac.signal,
  )
  const store = new MemoryAttachmentStore(ctx)
  const dispRec = runtime.registerFileReceiptResolver((_a, rid) => {
    if (rid === 'rec-1') {
      return { id: 'file-1' as FileAttachmentRef['id'], bytes: 3, name: 'a.txt' }
    }
    return undefined
  })
  const rMixed = await runtime.execute(
    agent,
    '/upload',
    [
      { type: 'image', mediaType: 'image/png', data: 'YWJj', name: 'pic.png' },
      { type: 'file', receiptId: 'rec-1' },
      { type: 'image', mediaType: 'image/jpeg', data: 'YQ==' },
    ],
    ac.signal,
  )
  trace(c, 1, 'admission_rejections_and_order', {
    noAccept: rNoAccept?.result,
    noStore: rNoStore?.result,
    mixed: rMixed?.result,
  })

  const rMissingRec = await runtime.execute(
    agent,
    '/upload',
    [{ type: 'file', receiptId: 'nope' }],
    ac.signal,
  )
  const rBadImg = await runtime.execute(
    agent,
    '/upload',
    [{ type: 'image', mediaType: 'image/png', data: '!!!' }],
    ac.signal,
  )
  store.failNext = new Error('disk offline')
  let nonAttErr = ''
  try {
    await runtime.execute(
      agent,
      '/upload',
      [{ type: 'image', mediaType: 'image/png', data: 'YWJj' }],
      ac.signal,
    )
  } catch (e) {
    nonAttErr = errNameAndMsg(e)
  }
  dispRec()
  trace(c, 2, 'receipt_errors_and_rethrow', {
    missingRec: rMissingRec?.result,
    badImg: rBadImg?.result,
    nonAttErr,
    lastDoneText: events[events.length - 1]?.data.text,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
