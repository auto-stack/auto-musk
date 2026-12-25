import { Context } from './rc/vendor/cordis/src/index.ts'
import { credentialKey } from './rc/packages/credentials/credentials/src/index.ts'
import AuthorizationService, {
  AuthorizationDeclinedError,
  AuthorizationError,
} from './rc/packages/credentials/authorization/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeHarness() {
  const records = new Map<string, unknown>()
  const settled: Array<{ key: string; settlement: string }> = []
  const warnings: string[] = []
  const listeners = new Map<string, Array<(...args: any[]) => unknown>>()
  const effectCleanups: Array<() => void> = []

  const ctx = new Context() as any
  ctx.logger.warn = (msg: any) => { warnings.push(String(msg)) }
  ctx.logger.debug = () => {}
  ctx.provide('credentials', {
    modifyRecord: async (key: string, fn: () => Promise<unknown>) => {
      const rec = await fn()
      if (rec === undefined) records.delete(key)
      else records.set(key, rec)
      for (const l of [...(ctx.events.dispatch('emit', ['credentials/record-updated', key]) ?? [])]) l(key)
    },
    describeRecord: async (key: string) => ({ configured: records.has(key) }),
  })
  ctx.on('authorization/settled', (key: string, settlement: string) => {
    settled.push({ key, settlement })
  })
  const svc = new AuthorizationService(ctx as Context)
  return { ctx, svc, records, settled, warnings, listeners }
}

const KEY = credentialKey('llm-pi-ai', 'openai-codex')

async function case1(): Promise<void> {
  const id = 'case_1_v01_register_list_describe_and_validation'
  const h = makeHarness()
  const dispose = h.svc.registerFlow({
    key: KEY,
    label: 'Codex',
    methods: [{ id: 'oauth', label: 'OAuth' }],
    run: async () => {},
  })
  const listed = h.svc.list()
  const desc = h.svc.describe(KEY)
  let dupCode = ''
  try {
    h.svc.registerFlow({
      key: KEY,
      label: 'Dup',
      methods: [{ id: 'oauth', label: 'OAuth' }],
      run: async () => {},
    })
  } catch (e: any) {
    dupCode = e.code
  }
  dispose()
  const afterDispose = h.svc.list()
  emit(id, 1, 'register_list_describe_duplicate_dispose', {
    listed_len: listed.length,
    desc_label: desc?.label,
    desc_in_flight: desc?.inFlight,
    dup_code: dupCode,
    after_dispose_len: afterDispose.length,
  })

  let noFlowCode = ''
  try {
    await h.svc.begin({ key: KEY, interaction: { notify: () => {}, prompt: async () => '' } })
  } catch (e: any) {
    noFlowCode = e.code
  }
  let ranPreAborted = false
  h.svc.registerFlow({
    key: KEY,
    label: 'Codex',
    methods: [{ id: 'oauth', label: 'OAuth' }],
    run: async () => { ranPreAborted = true },
  })
  let unknownCode = ''
  try {
    await h.svc.begin({ key: KEY, method: 'nope', interaction: { notify: () => {}, prompt: async () => '' } })
  } catch (e: any) {
    unknownCode = e.code
  }
  const ac = new AbortController()
  ac.abort()
  const preAb = await h.svc.begin({ key: KEY, signal: ac.signal, interaction: { notify: () => {}, prompt: async () => '' } })
  emit(id, 2, 'validation_and_pre_aborted', {
    no_flow_code: noFlowCode,
    unknown_code: unknownCode,
    pre_ab_status: preAb.status,
    ran_pre_aborted: ranPreAborted,
    settled_len: h.settled.length,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_commit_success_and_not_committed_guards'
  const h = makeHarness()
  let pickedMethod = ''
  let prompted = ''
  h.svc.registerFlow({
    key: KEY,
    label: 'Codex',
    methods: [{ id: 'oauth', label: 'OAuth' }],
    run: async (session) => {
      pickedMethod = session.method
      session.notify({ message: 'open browser' })
      prompted = await session.prompt({ kind: 'text', message: 'code' })
      await session.commit({ kind: 'api-key', value: 'sk-1' } as any)
    },
  })
  const okOut = await h.svc.begin({
    key: KEY,
    interaction: {
      notify: () => { throw new Error('surface closed') },
      prompt: async () => 'code-42',
    },
  })
  emit(id, 1, 'commit_success_and_notify_contained', {
    status: okOut.status,
    method: pickedMethod,
    prompted,
    configured: h.records.has(KEY),
    settled_0: h.settled[0]?.settlement,
    has_warn: h.warnings.length > 0,
  })

  const h2 = makeHarness()
  // Pre-populate stale record so only the per-attempt committed guard rejects a no-op re-auth.
  h2.records.set(KEY, { kind: 'api-key', value: 'sk-stale' })
  h2.svc.registerFlow({
    key: KEY,
    label: 'NoCommit',
    methods: [{ id: 'm1', label: 'M1' }],
    run: async () => {},
  })
  let noCommitCode = ''
  try {
    await h2.svc.begin({ key: KEY, interaction: { notify: () => {}, prompt: async () => '' } })
  } catch (e: any) {
    noCommitCode = e.code
  }
  const h3 = makeHarness()
  h3.svc.registerFlow({
    key: KEY,
    label: 'Delete',
    methods: [{ id: 'm1', label: 'M1' }],
    run: async (session) => { await session.commit(undefined as any) },
  })
  let delCode = ''
  try {
    await h3.svc.begin({ key: KEY, interaction: { notify: () => {}, prompt: async () => '' } })
  } catch (e: any) {
    delCode = e.code
  }
  emit(id, 2, 'not_committed_and_deleted_guards', {
    no_commit_code: noCommitCode,
    no_commit_settled: h2.settled[0]?.settlement,
    del_code: delCode,
    del_settled: h3.settled[0]?.settlement,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_concurrency_cancel_decline_and_orphan'
  const h = makeHarness()
  let releaseHang!: () => void
  h.svc.registerFlow({
    key: KEY,
    label: 'Hang',
    methods: [{ id: 'm1', label: 'M1' }],
    run: async () => { await new Promise<void>(r => { releaseHang = r }) },
  })
  const firstP = h.svc.begin({ key: KEY, interaction: { notify: () => {}, prompt: async () => '' } })
  let busyCode = ''
  try {
    await h.svc.begin({ key: KEY, interaction: { notify: () => {}, prompt: async () => '' } })
  } catch (e: any) {
    busyCode = e.code
  }
  const inFlightDuring = h.svc.describe(KEY)?.inFlight
  h.svc.cancel(KEY)
  const firstOut = await firstP
  releaseHang()
  emit(id, 1, 'already_in_flight_and_cancel', {
    busy_code: busyCode,
    in_flight_during: inFlightDuring,
    cancel_status: firstOut.status,
    in_flight_after: h.svc.describe(KEY)?.inFlight,
  })

  const h2 = makeHarness()
  h2.svc.registerFlow({
    key: KEY,
    label: 'Decline',
    methods: [{ id: 'm1', label: 'M1' }],
    run: async (session) => {
      try {
        await session.prompt({ kind: 'text', message: 'code' })
      } catch (e) {
        throw new Error('rewrapped', { cause: e })
      }
    },
  })
  const declOut = await h2.svc.begin({
    key: KEY,
    interaction: {
      notify: () => {},
      prompt: async () => { throw new AuthorizationDeclinedError('no thanks') },
    },
  })
  const h3 = makeHarness()
  let releaseCommit!: () => void
  h3.svc.registerFlow({
    key: KEY,
    label: 'Committing',
    methods: [{ id: 'm1', label: 'M1' }],
    run: async (session) => {
      await session.commit({ kind: 'api-key', value: 'sk-keep' } as any)
      await new Promise<void>(r => { releaseCommit = r })
    },
  })
  h3.ctx.credentials.modifyRecord = async (k: string, fn: () => Promise<unknown>) => {
    const rec = await fn()
    h3.svc.cancel(KEY)
    h3.records.set(k, rec)
    for (const l of [...(h3.ctx.events.dispatch('emit', ['credentials/record-updated', k]) ?? [])]) l(k)
  }
  const commP = h3.svc.begin({ key: KEY, interaction: { notify: () => {}, prompt: async () => '' } })
  for (let i = 0; i < 6; i++) await Promise.resolve()
  releaseCommit()
  const commOut = await commP
  emit(id, 2, 'decline_rewrap_and_committing_guard', {
    decl_status: declOut.status,
    decl_settled: h2.settled[0]?.settlement,
    comm_status: commOut.status,
    comm_configured: h3.records.has(KEY),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_settled_listener_containment_and_dispose'
  const h = makeHarness()
  let ranAfterThrow = false
  h.ctx.on('authorization/settled', () => { throw new Error('sync boom') })
  h.ctx.on('authorization/settled', async () => { throw new Error('async boom') })
  h.ctx.on('authorization/settled', () => { ranAfterThrow = true })
  h.svc.registerFlow({
    key: KEY,
    label: 'Contain',
    methods: [{ id: 'm1', label: 'M1' }],
    run: async (session) => { await session.commit({ kind: 'api-key', value: 'sk-ok' } as any) },
  })
  const out = await h.svc.begin({ key: KEY, interaction: { notify: () => {}, prompt: async () => '' } })
  for (let i = 0; i < 6; i++) await Promise.resolve()
  emit(id, 1, 'settled_listener_containment', {
    status: out.status,
    ran_after_throw: ranAfterThrow,
    warn_count_pos: h.warnings.length >= 2,
  })

  const h2 = makeHarness()
  let releaseHang!: () => void
  const dispose = h2.svc.registerFlow({
    key: KEY,
    label: 'Leave',
    methods: [{ id: 'm1', label: 'M1' }],
    run: async () => { await new Promise<void>(r => { releaseHang = r }) },
  })
  const leaveP = h2.svc.begin({ key: KEY, interaction: { notify: () => {}, prompt: async () => '' } })
  dispose()
  const leaveOut = await leaveP
  releaseHang()
  emit(id, 2, 'dispose_cancels_in_flight', {
    leave_status: leaveOut.status,
    list_after: h2.svc.list().length,
    err_is_harness: new AuthorizationError('x', 'C') instanceof Error,
  })
  console.log(`CASE_PASS|${id}`)
}

await case1()
await case2()
await case3()
await case4()
console.log('ALL_SPEC_PASS|4')
