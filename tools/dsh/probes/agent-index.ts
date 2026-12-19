import { Context } from '@deepseek-ai/cordis'
import AgentRegistry from '@deepseek-ai/dsh-agent'
import type { Agent, AgentFactory } from '@deepseek-ai/dsh-agent'
import { Session, SessionId } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function captureErrMsg(fn: () => unknown): string {
  try {
    fn()
    return 'DID_NOT_THROW'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

async function captureAsyncErrMsg(p: Promise<unknown>): Promise<string> {
  try {
    await p
    return 'DID_NOT_THROW'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

function makeAgent(rawId: string, session?: Session): Agent {
  const id = SessionId(rawId)
  const sess = session ?? Session.create(id)
  const ctx = new Context()
  return {
    id,
    options: {},
    session: sess,
    model: {} as never,
    inbox: { nextTurn: [], nextStep: [] } as never,
    status: 'idle',
    ctx,
    send: () => {},
    followup: () => {},
    steer: () => ({ outcome: Promise.resolve({ status: 'rejected' as const }) }),
    inject: () => {},
    cancel: () => {},
    runMaintenance: task => task(new AbortController().signal),
    whenIdle: () => Promise.resolve(),
  }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_registry_projection_and_typert'
  const ctx = new Context()
  const fiber = ctx.plugin(AgentRegistry)
  const beforeProj = ctx.get('agents') !== undefined
  await ctx.plugin(SessionProjectionRegistry)
  await fiber

  const session = Session.create(SessionId('turn-pos'))
  const tb0 = ctx.agents.turnBoundaryOf(session)
  session.append('turn/start', { turn: 3 })
  session.append('step/start', { turn: 3, step: 1 })
  const tb1 = ctx.agents.turnBoundaryOf(session)

  trace(c, 1, 'projection_wait_and_boundary', {
    beforeProj,
    afterProj: ctx.get('agents') !== undefined,
    tb0,
    tb1,
  })

  const lookups = new Map<string, { parameter: string; wire: string; resource: string; resolve: (id: string) => unknown }>()
  const hosts = new Map<string, { wire: string; resource: string; resolve: (id: string) => unknown }>()
  ctx.provide('typert', {
    lookups: { register: (name: string, cfg: never) => { lookups.set(name, cfg); return () => { lookups.delete(name) } } },
    contexts: { registerHost: (name: string, cfg: never) => { hosts.set(name, cfg); return () => { hosts.delete(name) } } },
  } as never)
  await Promise.resolve()
  const a = makeAgent('remote-1')
  const disposeA = await ctx.agents.register(a)
  const lu = lookups.get('agent')!
  const hc = hosts.get('agent')!
  const resolvedMatch = lu.resolve(a.id) === a
  const ctxMatch = hc.resolve(a.id) === a.ctx
  await disposeA()
  const afterDisposeFound = lu.resolve(a.id) !== undefined
  await fiber.dispose()

  trace(c, 2, 'typert_lookup_and_host', {
    lookupParam: lu.parameter,
    lookupWire: lu.wire,
    lookupRes: lu.resource,
    resolvedMatch,
    ctxMatch,
    afterDisposeFound,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_factory_create_resume_and_errors'
  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  const fiber = await ctx.plugin(AgentRegistry)

  const noFacCreate = await captureAsyncErrMsg(ctx.agents.create({ sessionId: SessionId('s0') }))
  const noFacResume = await captureAsyncErrMsg(ctx.agents.resume({ resumeSessionId: SessionId('r0') }))

  const calls: string[] = []
  const factory: AgentFactory = {
    async createAgent(_ownerCtx, opts) {
      calls.push(`create:${opts.sessionId}`)
      return { agent: makeAgent(opts.sessionId), dispose: () => Promise.resolve() }
    },
    async resume(_ownerCtx, opts) {
      calls.push(`resume:${opts.resumeSessionId}`)
      return { agent: makeAgent(opts.resumeSessionId), dispose: () => Promise.resolve() }
    },
  }
  const disposeFac = ctx.agents.setFactory(factory)
  const dupFac = captureErrMsg(() => ctx.agents.setFactory(factory))

  trace(c, 1, 'factory_missing_and_duplicate', {
    noFacCreate,
    noFacResume,
    dupFac,
  })

  const h1 = await ctx.agents.create({ sessionId: SessionId('c-1') })
  const h2 = await ctx.agents.resume({ resumeSessionId: SessionId('r-1') })
  disposeFac()
  const afterClear = await captureAsyncErrMsg(ctx.agents.create({ sessionId: SessionId('c-2') }))
  await fiber.dispose()

  trace(c, 2, 'factory_delegate_and_clear', {
    calls,
    h1Id: h1.agent.id,
    h2Id: h2.agent.id,
    afterClear,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_register_enter_announce_and_dispose'
  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  const fiber = await ctx.plugin(AgentRegistry)
  const lifecycle: string[] = []
  const warnings: string[] = []
  const logger = ctx.logger as unknown as { warn: (msg: string) => void }
  logger.warn = (msg: string) => { warnings.push(String(msg)) }

  const mismatchErr = captureErrMsg(() => ctx.agents.enter(makeAgent('a-id', Session.create(SessionId('s-id')))))
  ctx.on('agent/created', ({ agent }) => { lifecycle.push(`created:${agent.id}`) })
  ctx.on('agent/disposed', ({ agent }) => { lifecycle.push(`disposed:${agent.id}`) })

  const a1 = makeAgent('a1')
  const disposeA1 = await ctx.agents.register(a1)
  const dupErr = await captureAsyncErrMsg(Promise.resolve(ctx.agents.register(makeAgent('a1'))))
  const listLen = ctx.agents.list().length
  const getMatch = ctx.agents.get(a1.id) === a1
  await disposeA1()
  const afterGet = ctx.agents.get(a1.id) !== undefined

  trace(c, 1, 'register_mismatch_dup_lifecycle', {
    mismatchErr,
    dupErr,
    listLen,
    getMatch,
    afterGet,
    lifecycle,
  })

  const order: string[] = []
  const r = makeAgent('reent')
  let detachR: () => void = () => {}
  ctx.on('agent/created', () => {
    if (order.length === 0) {
      order.push(`first:${ctx.agents.get(r.id) === r}`)
      detachR()
      order.push(`after-detach:${ctx.agents.get(r.id) === r}`)
    }
  })
  ctx.on('agent/created', () => {
    if (order.length === 2) {
      order.push(`second:${ctx.agents.get(r.id) === r}`)
    }
  })
  ctx.on('agent/disposed', () => {
    if (order.length === 3) {
      order.push('disposed')
    }
  })
  detachR = ctx.agents.enter(r)
  await ctx.agents.announce(r, 'startup')
  const reAnn = await captureAsyncErrMsg(ctx.agents.announce(r, 'startup'))
  const staleCheck = ctx.agents.get(r.id) !== undefined
  await fiber.dispose()

  trace(c, 2, 'enter_announce_deferred_detach', {
    order,
    reAnn,
    staleCheck,
    warnCount: warnings.length,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_initiator_scope_overlap_and_teardown'
  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  const fiber = await ctx.plugin(AgentRegistry)
  const svc = ctx.agents
  const a = makeAgent('init-a')
  const b = makeAgent('init-b')

  const absent = svc.currentInitiator() === undefined
  const reqErr = captureErrMsg(() => svc.requireInitiator())
  const observed: string[] = []
  svc.withInitiator(a, () => {
    observed.push(svc.requireInitiator().id)
    svc.withInitiator(b, () => {
      observed.push(svc.requireInitiator().id)
    })
    observed.push(svc.requireInitiator().id)
    svc.withoutInitiator(() => {
      observed.push(svc.currentInitiator() === undefined ? 'none' : 'some')
    })
    observed.push(svc.requireInitiator().id)
  })
  const afterSync = svc.currentInitiator() === undefined

  trace(c, 1, 'initiator_nesting_and_clear', {
    absent,
    reqErr,
    observed,
    afterSync,
  })

  const release = Promise.withResolvers<boolean>()
  const asyncSeen: string[] = []
  const pending = svc.withInitiator(a, async () => {
    await release.promise
    asyncSeen.push(svc.requireInitiator().id)
  })
  let disposed = false
  const disposal = fiber.dispose().then(() => { disposed = true })
  await Promise.resolve()
  const closingErr = captureErrMsg(() => svc.withInitiator(a, () => 1))
  const disposedBeforeRelease = disposed
  release.resolve(true)
  await pending
  await disposal
  const afterReadErr = captureErrMsg(() => svc.currentInitiator())

  trace(c, 2, 'initiator_drain_and_dispose', {
    closingErr,
    disposedBeforeRelease,
    asyncSeen,
    disposedAfterRelease: disposed,
    afterReadErr,
  })
  console.log(`CASE_PASS|${c}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main()
