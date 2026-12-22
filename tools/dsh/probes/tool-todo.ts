import { Context } from '@deepseek-ai/cordis'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import SessionStore, { SessionId } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import ToolRegistry, { validateJsonSchemaValue } from '@deepseek-ai/dsh-tools'
import * as toolTodo from '@deepseek-ai/dsh-tool-todo'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

async function settle(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

async function mountStack(allowParallel: boolean): Promise<{ ctx: Context; fiber: Awaited<ReturnType<Context['plugin']>> }> {
  const ctx = new Context()
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(ToolRegistry)
  const fiber = await ctx.plugin(toolTodo, { allowParallelInProgress: allowParallel })
  await settle()
  return { ctx, fiber }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_plugin_shape_and_schema'
  const { ctx } = await mountStack(false)
  const def = ctx.tools.get('todo_write')!
  const singleHasOne = def.description.includes('exactly one todo `in_progress`')
  const { ctx: ctx2 } = await mountStack(true)
  const def2 = ctx2.tools.get('todo_write')!
  const parallelHasSeveral = def2.description.includes('several only when work runs in parallel')

  trace(c, 1, 'plugin_exports_and_descriptions', {
    pluginName: toolTodo.name,
    inject: [...toolTodo.inject],
    hasDefault: 'default' in toolTodo,
    toolName: def.name,
    singleHasOne,
    parallelHasSeveral,
  })

  const badStatus = validateJsonSchemaValue(def.parameters, { todos: [{ content: 'a', status: 'bogus' }] })
  const nonArr = validateJsonSchemaValue(def.parameters, { todos: 'nope' })
  const extraKey = validateJsonSchemaValue(def.parameters, { todos: [{ content: 'a', status: 'pending', extra: true }] })

  trace(c, 2, 'schema_rejects_bad_inputs', {
    badStatusOk: badStatus.length === 0,
    nonArrOk: nonArr.length === 0,
    extraKeyOk: extraKey.length === 0,
  })
  await ctx.fiber.dispose()
  await ctx2.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_trim_counts_render_and_present'
  const { ctx } = await mountStack(false)
  const session = ctx.sessions.create(SessionId('s-todo'))
  const def = ctx.tools.get('todo_write')!
  const inputTodos = [
    { content: '  Write plan  ', status: 'completed' },
    { content: 'Implement core', status: 'in_progress' },
    { content: 'Ship release', status: 'pending' },
  ]
  const raw = await def.execute({ todos: inputTodos } as never, { agent: { session } } as never) as {
    todos: { content: string; status: string }[]
    counts: { pending: number; inProgress: number; completed: number }
  }
  const rendered = def.output!.render({ todos: inputTodos } as never, raw as never)
  const card = def.presentCall!({ todos: inputTodos } as never)

  trace(c, 1, 'trim_append_and_counts', {
    firstContent: raw.todos[0]!.content,
    counts: raw.counts,
    renderedText: rendered[0]!.type === 'text' ? rendered[0]!.text : '',
    cardTitle: card.title,
    cardKind: card.kind,
  })

  const events = session.snapshotEvents().filter(e => e.type === 'todo/write')
  const second = [{ content: 'Second list', status: 'pending' }]
  await def.execute({ todos: second } as never, { agent: { session } } as never)
  const events2 = session.snapshotEvents().filter(e => e.type === 'todo/write')
  const lastData = events2[events2.length - 1]!.data as { todos: { content: string; status: string }[] }

  trace(c, 2, 'last_write_wins_event_log', {
    firstEventCount: events.length,
    secondEventCount: events2.length,
    latestContent: lastData.todos[0]!.content,
    derivedMessages: session.snapshotEvents().filter(e => e.type === 'user/message').length,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_validation_and_parallel_policy'
  const { ctx: singleCtx } = await mountStack(false)
  const s1 = singleCtx.sessions.create(SessionId('s-val'))
  const d1 = singleCtx.tools.get('todo_write')!

  let emptyErr = ''
  try {
    await d1.execute({ todos: [{ content: '   ', status: 'pending' }] } as never, { agent: { session: s1 } } as never)
  } catch (e) {
    emptyErr = errMsg(e)
  }
  let dupErr = ''
  try {
    await d1.execute({
      todos: [
        { content: 'Same', status: 'pending' },
        { content: '  Same  ', status: 'completed' },
      ],
    } as never, { agent: { session: s1 } } as never)
  } catch (e) {
    dupErr = errMsg(e)
  }

  trace(c, 1, 'empty_and_duplicate_content_rejected', {
    emptyErr,
    dupErr,
  })

  const twoActive = [
    { content: 'One', status: 'in_progress' },
    { content: 'Two', status: 'in_progress' },
  ]
  let singleErr = ''
  try {
    await d1.execute({ todos: twoActive } as never, { agent: { session: s1 } } as never)
  } catch (e) {
    singleErr = errMsg(e)
  }

  const { ctx: parCtx } = await mountStack(true)
  const s2 = parCtx.sessions.create(SessionId('s-par'))
  const d2 = parCtx.tools.get('todo_write')!
  const parRes = await d2.execute({ todos: twoActive } as never, { agent: { session: s2 } } as never) as {
    counts: { pending: number; inProgress: number; completed: number }
  }

  trace(c, 2, 'single_vs_parallel_in_progress', {
    singleErr,
    parallelInProgress: parRes.counts.inProgress,
  })
  await singleCtx.fiber.dispose()
  await parCtx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_projection_fold_and_disposal'
  const { ctx, fiber } = await mountStack(false)
  const def = ctx.tools.get('todo_write')!
  let noAgentErr = ''
  try {
    await def.execute({ todos: [{ content: 'x', status: 'pending' }] } as never, {} as never)
  } catch (e) {
    noAgentErr = errMsg(e)
  }
  const session = ctx.sessions.create(SessionId('s-proj'))
  const initVal = ctx.sessionProjections.snapshot(session).values.todos
  await def.execute({ todos: [{ content: 'Step 1', status: 'in_progress' }] } as never, { agent: { session } } as never)
  const afterWrite = ctx.sessionProjections.snapshot(session).values.todos as { content: string }[]
  const inSummary = ctx.sessionProjections.summaryKeys().has('todos' as never)

  trace(c, 1, 'no_agent_rejected_and_projection_write', {
    noAgentErr,
    initIsNull: initVal === null,
    afterWriteFirst: afterWrite[0]!.content,
    inSummary,
  })

  session.append('turn/start', { turn: 2 })
  const afterTurnStart = ctx.sessionProjections.snapshot(session).values.todos
  const presentBefore = ctx.tools.get('todo_write') !== undefined
  await fiber.dispose()
  await settle()
  const presentAfter = ctx.tools.get('todo_write') !== undefined

  trace(c, 2, 'turn_start_clears_and_dispose_unregisters', {
    afterTurnStartIsNull: afterTurnStart === null,
    presentBefore,
    presentAfter,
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
