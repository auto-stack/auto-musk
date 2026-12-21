import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { SESSION_FORMAT_VERSION, Session, SessionId } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import SandboxPolicyService, { SANDBOX_MODES, setSandboxMode } from '@deepseek-ai/dsh-sandbox-policy'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function makeSession(id: string, cwd?: string): Session {
  const sessionId = SessionId(id)
  return Session.create(sessionId, undefined, {
    version: SESSION_FORMAT_VERSION,
    id: sessionId,
    createdAt: 0,
    isSeeded: false,
    ...(cwd === undefined ? {} : { cwd }),
  })
}

async function policyContext(ctx: Context, active?: Session): Promise<string | undefined> {
  const assembly = active === undefined
    ? await ctx.systemPrompt.assemble()
    : await ctx.systemPrompt.assemble({ agent: { session: active } as Agent })
  return assembly.contexts.find(c => c.name === 'sandbox:policy')?.text
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_defaults_config_and_validation'
  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SandboxPolicyService, { mode: 'workspace-write', workspaceRoot: '/ws/../ws/./sub' })
  trace(c, 1, 'modes_and_defaults', {
    modes: [...SANDBOX_MODES],
    defaultMode: ctx.sandboxPolicy.defaultMode,
    workspaceRoot: ctx.sandboxPolicy.workspaceRoot,
    agentless: ctx.sandboxPolicy.resolve(),
  })
  await ctx.fiber.dispose()

  const captureLoadErr = async (cfg: Record<string, unknown>) => {
    const c2 = new Context()
    try {
      await c2.plugin(SessionProjectionRegistry)
      await c2.plugin(SandboxPolicyService, cfg as never)
      return { rejected: false, hasSvc: c2.get('sandboxPolicy') !== undefined, hasMsg: false }
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err)
      return { rejected: true, hasSvc: c2.get('sandboxPolicy') !== undefined, hasMsg: m.length > 0 }
    } finally {
      await c2.fiber.dispose()
    }
  }
  const relWs = await captureLoadErr({ workspaceRoot: 'relative/workspace' })
  const nulWs = await captureLoadErr({ workspaceRoot: '/invalid\0root' })
  const relExtra = await captureLoadErr({ workspaceRoot: '/ws', additionalWritableRoots: ['relative/extra'] })
  const badMode = await captureLoadErr({ workspaceRoot: '/ws', mode: 'yolo' })
  trace(c, 2, 'config_validation', { relWs, nulWs, relExtra, badMode })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_session_mode_projection_and_resolve'
  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SandboxPolicyService, { mode: 'workspace-write', workspaceRoot: '/fallback' })
  const first = makeSession('sess-first', '/projects/first')
  const second = makeSession('sess-second', '/projects/second')
  const noCwd = makeSession('sess-no-cwd')
  setSandboxMode(second, 'read-only')
  trace(c, 1, 'resolve_matrix', {
    first: ctx.sandboxPolicy.resolve({ session: first }),
    second: ctx.sandboxPolicy.resolve({ session: second }),
    approved: ctx.sandboxPolicy.resolve({ session: second, mode: 'danger-full-access' }),
    noCwdRoot: ctx.sandboxPolicy.resolve({ session: noCwd }).workspaceRoot,
    overrideFirstUndef: ctx.sandboxPolicy.overrideOf(first) === undefined,
    overrideSecond: ctx.sandboxPolicy.overrideOf(second),
    projVal: ctx.sessionProjections.checkpoint(second).sandboxMode?.val ?? null,
    modeEventCount: second.snapshotEvents().filter(e => e.type === 'sandbox/mode').length,
  })

  const badCwd = '/invalid\0session'
  let errInfo = { name: '', code: '', message: '' }
  try {
    ctx.sandboxPolicy.resolve({ session: makeSession('sess-bad', badCwd) })
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string }
    errInfo = { name: e.name ?? '', code: e.code ?? '', message: e.message ?? '' }
  }
  trace(c, 2, 'invalid_session_cwd', { errInfo })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_writable_root_registrations'
  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  const configured = ['/shared', '/shared/../work']
  await ctx.plugin(SandboxPolicyService, {
    mode: 'workspace-write',
    workspaceRoot: '/fallback',
    additionalWritableRoots: configured,
  })
  configured.push('/late')
  const s1 = makeSession('s1', '/ws')
  const s2 = makeSession('s2', '/ws')
  const before = ctx.sandboxPolicy.resolve({ session: s1 })
  const remove = ctx.sandboxPolicy.registerWritableRoot(s1, '/memory')
  const granted = ctx.sandboxPolicy.resolve({ session: s1 })
  const resumed = Session.create(s1.id, s1.snapshotEvents(), s1.header)
  trace(c, 1, 'live_isolation_and_freeze', {
    beforeRoots: before.additionalWritableRoots,
    grantedRoots: granted.additionalWritableRoots,
    grantedFrozen: Object.isFrozen(granted.additionalWritableRoots),
    s2Roots: ctx.sandboxPolicy.resolve({ session: s2 }).additionalWritableRoots,
    resumedRoots: ctx.sandboxPolicy.resolve({ session: resumed }).additionalWritableRoots,
  })

  const active = makeSession('dup')
  const childFiber = await ctx.plugin({
    inject: ['sandboxPolicy'],
    apply(scope: Context) {
      scope.sandboxPolicy.registerWritableRoot(active, '/memory')
      scope.sandboxPolicy.registerWritableRoot(active, '/plugin-only')
      scope.sandboxPolicy.registerWritableRoot(active, '/shared')
    },
  })
  const remActive = ctx.sandboxPolicy.registerWritableRoot(active, '/memory')
  const withBoth = ctx.sandboxPolicy.resolve({ session: active }).additionalWritableRoots
  await childFiber.dispose()
  const afterPluginDispose = ctx.sandboxPolicy.resolve({ session: active }).additionalWritableRoots
  remActive()
  remActive()
  const afterExplicitDispose = ctx.sandboxPolicy.resolve({ session: active }).additionalWritableRoots
  remove()
  const s1AfterRemove = ctx.sandboxPolicy.resolve({ session: s1 }).additionalWritableRoots
  trace(c, 2, 'ownership_and_disposal', {
    withBoth,
    afterPluginDispose,
    afterExplicitDispose,
    s1AfterRemove,
    grantedRetained: granted.additionalWritableRoots,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_policy_context_and_hmr'
  const ctx = new Context()
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(SessionProjectionRegistry)
  const pf = await ctx.plugin(SandboxPolicyService, {
    mode: 'workspace-write',
    workspaceRoot: '/fallback',
    additionalWritableRoots: ['/projects/shared/.git', '/projects/shared/worktrees'],
  })
  const active = makeSession('ctx-s1', '/projects/current')
  const wwText = await policyContext(ctx, active)
  setSandboxMode(active, 'read-only')
  const roText = await policyContext(ctx, active)
  setSandboxMode(active, 'danger-full-access')
  const dfText = await policyContext(ctx, active)
  const agentlessText = await policyContext(ctx)
  trace(c, 1, 'render_all_modes', { wwText, roText, dfText, agentlessText })

  const resumed = Session.create(active.id, active.snapshotEvents(), active.header)
  const resumedText = await policyContext(ctx, resumed)
  await pf.dispose()
  const afterDisposeSvcUndef = ctx.get('sandboxPolicy') === undefined
  const afterDisposeCtxUndef = (await policyContext(ctx, makeSession('after'))) === undefined
  trace(c, 2, 'resume_and_hmr_dispose', { resumedText, afterDisposeSvcUndef, afterDisposeCtxUndef })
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
