// Behavioral trace probe for PLAN-159 (`@deepseek-ai/dsh-command-feedback`).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { SessionId } from '@deepseek-ai/dsh-session'
import { remoteMethods } from '@deepseek-ai/dsh-typert-protocol'
import * as commandFeedback from '@deepseek-ai/dsh-command-feedback'

const FIXED_ANON_ID = '01234567-89ab-4cde-8f01-23456789abcd'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeFakeSession(id: string) {
  const events: Array<{ type: string; data: unknown }> = []
  return {
    id,
    events,
    append(type: string, data: unknown) {
      events.push({ type, data })
    },
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_categories_and_record_feedback'
  const session = makeFakeSession('s1')
  commandFeedback.recordFeedback(session as never, { text: '  hello world  ' })
  commandFeedback.recordFeedback(session as never, { text: ' \n\t ', category: 'service-stability' })
  commandFeedback.recordFeedback(session as never, {})
  emit(cid, 1, 'categories_and_plugin_meta', {
    name: commandFeedback.name,
    inject: commandFeedback.inject,
    categories: commandFeedback.FEEDBACK_CATEGORIES,
  })
  emit(cid, 2, 'recorded_events', {
    events: session.events,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_remote_service_record'
  const ctx = new Context()
  const sessionsMap = new Map<string, ReturnType<typeof makeFakeSession>>()
  const sLive = makeFakeSession('live-1')
  sessionsMap.set('live-1', sLive)
  ctx.provide('sessions', {
    get: (id: string) => sessionsMap.get(id),
  } as never)
  const svc = new commandFeedback.SessionFeedbackService(ctx)
  const okRes = await svc.record({ sessionId: SessionId('live-1'), text: ' great ', category: 'task-result' })
  const missRes = await svc.record({ sessionId: SessionId('missing-1'), text: 'nope' })
  emit(cid, 1, 'remote_metadata', {
    serviceKey: svc.typertRemote.serviceKey,
    namespace: svc.typertRemote.namespace,
    methods: remoteMethods(svc),
  })
  emit(cid, 2, 'remote_results', {
    okRes,
    missRes,
    events: sLive.events,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_apply_and_feedback_command'
  const home = mkdtempSync(join(tmpdir(), 'dsh-cf-probe-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  writeFileSync(join(home, '.anonymous-user-id'), FIXED_ANON_ID, 'utf8')
  try {
    const ctx = new Context()
    let registered: {
      definitionId: string
      name: string
      description: string
      input: unknown
      recordInput: boolean
      handler: (inv: { agent: { session: unknown }; rawInput: string }) => { kind: string; text?: string }
    } | undefined
    ctx.provide('sessions', { get: () => undefined } as never)
    ctx.provide('commands', {
      register(def: typeof registered) {
        registered = def
      },
    } as never)
    commandFeedback.apply(ctx)
    const session = makeFakeSession('cmd-s1')
    const blankRes = registered!.handler({ agent: { session }, rawInput: '   \n\t ' })
    const okRes = registered!.handler({ agent: { session }, rawInput: ' /plan felt slow ' })
    emit(cid, 1, 'command_registration', {
      definitionId: registered!.definitionId,
      name: registered!.name,
      description: registered!.description,
      input: registered!.input,
      recordInput: registered!.recordInput,
    })
    emit(cid, 2, 'command_results', {
      blankRes,
      okRes,
      events: session.events,
    })
    await ctx.fiber.dispose()
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    rmSync(home, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
