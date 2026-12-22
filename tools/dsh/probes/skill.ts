import { Context } from '@deepseek-ai/cordis'
import { bindScopeParent, createScope, scopeOf } from '@deepseek-ai/dsh-scope'
import SkillRegistry, {
  BUNDLED_SKILL_RANK,
  escapeText,
  isModelInvocable,
  isSkillName,
  isUserInvocable,
  renderSkillContent,
} from '@deepseek-ai/dsh-skill'
import type { SkillCandidate, SkillDefinition, SkillProviderControl } from '@deepseek-ai/dsh-skill'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

async function settle(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

function captureErr(fn: () => unknown): { name: string; msg: string } {
  try {
    fn()
    return { name: 'NONE', msg: '' }
  } catch (e: unknown) {
    const err = e as { name?: unknown; message?: unknown }
    return { name: String(err?.name ?? 'Error'), msg: String(err?.message ?? String(e)) }
  }
}

async function captureAsyncErr(fn: () => Promise<unknown>): Promise<{ name: string; msg: string }> {
  try {
    await fn()
    return { name: 'NONE', msg: '' }
  } catch (e: unknown) {
    const err = e as { name?: unknown; message?: unknown }
    return { name: String(err?.name ?? 'Error'), msg: String(err?.message ?? String(e)) }
  }
}

function makeWarningCtx(): { ctx: Context; warnings: string[] } {
  const ctx = new Context()
  const warnings: string[] = []
  ctx.logger.warn = (...args: unknown[]) => {
    warnings.push(String(args[0] ?? ''))
    return undefined as never
  }
  return { ctx, warnings }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_name_policy_and_render'
  const names = ['', 'alpha', 'a-b-2', 'Alpha', '-lead', 'trail-', 'double--dash', 'with space', 'a_b']
  const nameResults = names.map(n => isSkillName(n))
  const policies = [
    isModelInvocable({ invocation: { modelInvocable: true, userInvocable: false } }),
    isUserInvocable({ invocation: { modelInvocable: true, userInvocable: false } }),
    isModelInvocable({ invocation: { modelInvocable: false, userInvocable: true } }),
    isUserInvocable({ invocation: { modelInvocable: false, userInvocable: true } }),
  ]
  trace(c, 1, 'name_grammar_and_policy', {
    bundledRank: BUNDLED_SKILL_RANK,
    nameResults,
    policies,
    escaped: escapeText('a & b <tag>'),
  })

  const rendered = [
    renderSkillContent({
      name: 'dir-skill',
      provider: 'fs',
      resourceBase: { kind: 'directory', path: '/tmp/a&b' },
      content: 'body <raw> "kept"',
    }),
    renderSkillContent({
      name: 'url-skill',
      provider: 'http',
      resourceBase: { kind: 'url', url: 'https://example.com/a?x=1&y=2' },
      content: 'url body',
    }),
    renderSkillContent({
      name: 'opaque-skill',
      provider: 'mem',
      resourceBase: { kind: 'opaque', description: 'bundle <1>' },
      content: 'opaque body',
    }),
    renderSkillContent({
      name: 'a&"b"<c>',
      provider: 'prov<1>',
      content: 'verbatim & <x> > y',
    }),
  ]
  trace(c, 2, 'render_variants', { rendered })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_registry_rank_cache_and_invalidation'
  const { ctx, warnings } = makeWarningCtx()
  let changes = 0
  ctx.on('skills/change', () => {
    changes += 1
    throw new Error('sync boom')
  })
  ctx.on('skills/change', async () => {
    await Promise.resolve()
    throw new Error('async boom')
  })
  await ctx.plugin(SkillRegistry, { collectCacheMaxEntries: 1 })

  const rtDisp1 = ctx.skills.register({
    name: 'rt-one',
    description: 'runtime skill',
    source: 'runtime',
    content: 'rt body',
  })
  const rtDispDup = ctx.skills.register({
    name: 'rt-one',
    description: 'dup runtime',
    source: 'runtime',
    content: 'dup body',
  })
  rtDispDup()

  let p1ListCalls = 0
  let p1Ctrl: SkillProviderControl | undefined
  let p1WrongName = false
  const p1Disp = ctx.skills.registerProvider((ctrl) => {
    p1Ctrl = ctrl
    return {
      name: 'alpha-prov',
      async list() {
        p1ListCalls += 1
        return [
          {
            name: 'shared-skill',
            description: 'alpha wins rank 100',
            invocation: { modelInvocable: true, userInvocable: false },
            source: 'project-dsh',
            provider: 'alpha-prov',
            rank: 100,
            locator: 'alpha-loc',
          },
          {
            name: 'zeta-skill',
            description: 'zeta',
            invocation: { modelInvocable: true, userInvocable: true },
            source: 'custom',
            provider: 'alpha-prov',
            rank: 400,
            locator: 'zeta-loc',
          },
        ]
      },
      async get(candidate: SkillCandidate): Promise<SkillDefinition | undefined> {
        if (p1WrongName) {
          return {
            name: 'other-name',
            description: 'wrong',
            invocation: candidate.invocation,
            source: candidate.source,
            provider: candidate.provider,
            content: 'oops',
          }
        }
        return {
          name: candidate.name,
          description: candidate.description,
          invocation: candidate.invocation,
          source: candidate.source,
          provider: candidate.provider,
          content: `body:${String(candidate.locator)}`,
        }
      },
    }
  })

  let p2Complete = true
  const p2Disp = ctx.skills.registerProvider(() => ({
    name: 'beta-prov',
    async list() {
      return {
        complete: p2Complete,
        candidates: [
          {
            name: 'shared-skill',
            description: 'beta loses rank 200',
            invocation: { modelInvocable: true, userInvocable: true },
            source: 'user-dsh',
            provider: 'beta-prov',
            rank: 200,
            locator: 'beta-loc',
          },
        ],
      }
    },
    async get() {
      return undefined
    },
  }))

  const snap1 = await ctx.skills.snapshot({ cwd: '/w1' })
  const list2 = await ctx.skills.list({ cwd: '/w1' })
  const listCallsAfterCacheHit = p1ListCalls

  p1Ctrl?.invalidate()
  const list3 = await ctx.skills.list({ cwd: '/w1' })
  const listCallsAfterInvalidate = p1ListCalls

  p2Complete = false
  const snapIncomplete = await ctx.skills.snapshot({ cwd: '/w2' })
  const snapIncompleteAgain = await ctx.skills.snapshot({ cwd: '/w2' })
  const listCallsAfterIncomplete = p1ListCalls
  p2Complete = true

  await settle()
  trace(c, 1, 'rank_cache_and_incomplete', {
    snap1Names: snap1.skills.map(s => s.name),
    snap1Complete: snap1.complete,
    list2Names: list2.map(s => s.name),
    list3Names: list3.map(s => s.name),
    sharedProvider: snap1.skills.find(s => s.name === 'shared-skill')?.provider ?? '',
    listCallsAfterCacheHit,
    listCallsAfterInvalidate,
    incompleteFlag: snapIncomplete.complete,
    incompleteFlagAgain: snapIncompleteAgain.complete,
    listCallsAfterIncomplete,
    changes,
    hasDupWarn: warnings.some(w => w.includes('runtime skill "rt-one" ignored')),
    hasShadowWarn: warnings.some(w => w.includes('skill "shared-skill" from user-dsh ignored')),
  })

  p1WrongName = true
  const mismatchDef = await ctx.skills.get('shared-skill', { cwd: '/w1' })
  const listCallsAfterMismatch = p1ListCalls
  await ctx.skills.list({ cwd: '/w1' })
  const listCallsAfterMismatchRefetch = p1ListCalls

  const changesBeforeDispose = changes
  p1Disp()
  const signalAbortedOnDispose = p1Ctrl?.signal.aborted === true
  const changesAfterP1Dispose = changes
  p1Ctrl?.invalidate()
  const changesAfterStaleInvalidate = changes
  p2Disp()
  rtDisp1()
  const finalList = await ctx.skills.list({ cwd: '/w1' })
  const badGet = await ctx.skills.get('BAD NAME')
  await settle()
  trace(c, 2, 'mismatch_invalidation_and_dispose', {
    mismatchIsUndefined: mismatchDef === undefined,
    listCallsAfterMismatch,
    listCallsAfterMismatchRefetch,
    signalAbortedOnDispose,
    disposeNotified: changesAfterP1Dispose > changesBeforeDispose,
    staleInvalidateIgnored: changesAfterStaleInvalidate === changesAfterP1Dispose,
    finalLen: finalList.length,
    missingInvalidNameIsUndefined: badGet === undefined,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_validation_and_abort'
  const badCapErrors = [0, -1, 1.5, Number.NaN].map((cap) => {
    const { ctx } = makeWarningCtx()
    return captureErr(() => new SkillRegistry(ctx, { collectCacheMaxEntries: cap }))
  })
  const { ctx, warnings } = makeWarningCtx()
  await ctx.plugin(SkillRegistry)
  const reservedErr = captureErr(() => ctx.skills.registerProvider(() => ({
    name: 'runtime',
    async list() { return [] },
    async get() { return undefined },
  })))
  const badRuntimeErr = captureErr(() => ctx.skills.register({
    name: 'BadName',
    description: 'x',
    source: 'runtime',
    content: 'x',
  }))
  const emptyDescErr = captureErr(() => ctx.skills.register({
    name: 'ok-name',
    description: '',
    source: 'runtime',
    content: 'x',
  }))
  trace(c, 1, 'config_and_registration_errors', {
    badCapErrors,
    reservedErr,
    badRuntimeErr,
    emptyDescErr,
  })

  const dupDisp = ctx.skills.registerProvider(() => ({
    name: 'dup',
    async list() { return [] },
    async get() { return undefined },
  }))
  const dupErr = captureErr(() => ctx.skills.registerProvider(() => ({
    name: 'dup',
    async list() { return [] },
    async get() { return undefined },
  })))
  dupDisp()

  const badObsDisp = ctx.skills.registerProvider(() => ({
    name: 'bad-obs',
    async list() { return { candidates: 'nope', complete: true } as never },
    async get() { return undefined },
  }))
  const badObsErr = await captureAsyncErr(() => ctx.skills.list())
  badObsDisp()

  const badCandDisp = ctx.skills.registerProvider(() => ({
    name: 'bad-cand',
    async list() {
      return [{
        name: 'valid-name',
        description: 'ok',
        invocation: { modelInvocable: true, userInvocable: true },
        source: 'custom',
        provider: 'other-prov',
        rank: 100,
        locator: null,
      }]
    },
    async get() { return undefined },
  }))
  const badCandErr = await captureAsyncErr(() => ctx.skills.list())
  badCandDisp()

  const hostileDisp = ctx.skills.registerProvider(() => ({
    name: 'hostile',
    async list() {
      throw {
        toString() {
          throw new Error('unrenderable')
        },
      }
    },
    async get() { return undefined },
  }))
  const hostileSnap = await ctx.skills.snapshot()
  hostileDisp()

  const ac = new AbortController()
  ac.abort(new Error('already stopped'))
  const preAbortErr = await captureAsyncErr(() => ctx.skills.list({ signal: ac.signal }))

  const acMid = new AbortController()
  const hangDisp = ctx.skills.registerProvider(() => ({
    name: 'hang',
    list() {
      return new Promise(() => {})
    },
    async get() { return undefined },
  }))
  const midPromise = captureAsyncErr(() => ctx.skills.list({ signal: acMid.signal }))
  acMid.abort(new Error('mid cancel'))
  const midAbortErr = await midPromise
  hangDisp()

  trace(c, 2, 'provider_validation_hostile_and_abort', {
    dupErr,
    badObsErr,
    badCandErr,
    hostileComplete: hostileSnap.complete,
    hostileWarnLogged: warnings.some(w => w.includes('[unrenderable thrown value]')),
    preAbortErr,
    midAbortErr,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_scoped_layers_and_recompose'
  const { ctx } = makeWarningCtx()
  let changes = 0
  ctx.on('skills/change', () => { changes += 1 })
  await ctx.plugin(SkillRegistry)

  const presetA = createScope(ctx, { preset: 'a' })
  const presetB = createScope(ctx, { preset: 'b' })
  const agentKey = { agent: 'x' }
  const binding = bindScopeParent(agentKey, scopeOf(presetA.ctx) as object)

  ctx.skills.register({
    name: 'shared',
    description: 'global wins rank',
    source: 'project-dsh',
    content: 'global',
  })

  const presetASkills = presetA.ctx.get('skills')!
  const presetBSkills = presetB.ctx.get('skills')!

  presetASkills.registerProvider(() => ({
    name: 'p-shared',
    async list() {
      return [
        {
          name: 'shared',
          description: 'presetA shadows global even with worse rank',
          invocation: { modelInvocable: true, userInvocable: true },
          source: 'custom',
          provider: 'p-shared',
          rank: 999,
          locator: 'a',
        },
        {
          name: 'from-a',
          description: 'only in A',
          invocation: { modelInvocable: true, userInvocable: true },
          source: 'custom',
          provider: 'p-shared',
          rank: 100,
          locator: 'a2',
        },
      ]
    },
    async get(cand: SkillCandidate) {
      return {
        name: cand.name,
        description: cand.description,
        invocation: cand.invocation,
        source: cand.source,
        provider: cand.provider,
        content: `content:${String(cand.locator)}`,
      }
    },
  }))

  let scopedCtrl: SkillProviderControl | undefined
  const pBDisp = presetBSkills.registerProvider((ctrl) => {
    scopedCtrl = ctrl
    return {
      name: 'p-shared',
      async list() {
        return [{
          name: 'from-b',
          description: 'only in B',
          invocation: { modelInvocable: true, userInvocable: true },
          source: 'custom',
          provider: 'p-shared',
          rank: 100,
          locator: 'b',
        }]
      },
      async get() { return undefined },
    }
  })

  const scopedDupErr = captureErr(() => presetBSkills.registerProvider(() => ({
    name: 'p-shared',
    async list() { return [] },
    async get() { return undefined },
  })))

  const globalList = await ctx.skills.list()
  const agentListA = await ctx.skills.list({ scope: agentKey })
  const agentSharedDef = await ctx.skills.get('shared', { scope: agentKey })

  trace(c, 1, 'scoped_isolation_and_shadow', {
    scopedDupErr,
    globalNames: globalList.map(s => s.name),
    agentNamesA: agentListA.map(s => s.name),
    agentSharedContent: agentSharedDef?.content ?? '',
  })

  binding.rebind(scopeOf(presetB.ctx) as object)
  const agentListB = await ctx.skills.list({ scope: agentKey })
  const changesBeforeDisp = changes
  pBDisp()
  const changesAfterDisp = changes
  const agentListAfterBDisp = await ctx.skills.list({ scope: agentKey })
  const changesBeforeStale = changes
  scopedCtrl?.invalidate()
  const changesAfterStale = changes

  trace(c, 2, 'rebind_dispose_and_stale_control', {
    agentNamesB: agentListB.map(s => s.name),
    agentNamesAfterBDisp: agentListAfterBDisp.map(s => s.name),
    disposeNotified: changesAfterDisp > changesBeforeDisp,
    staleIgnored: changesAfterStale === changesBeforeStale,
  })
  await presetA.dispose()
  await presetB.dispose()
  console.log(`CASE_PASS|${c}`)
}

await case1()
await case2()
await case3()
await case4()
console.log('ALL_SPEC_PASS|4')
