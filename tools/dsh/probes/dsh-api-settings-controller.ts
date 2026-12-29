import { Context } from './rc/vendor/cordis/src/index.ts'
import { remoteErrorOf, remoteMethods } from './rc/packages/typert/protocol/src/index.ts'
import CredentialsController from './rc/packages/api/settings-controller/src/credentials.ts'
import SettingsController from './rc/packages/api/settings-controller/src/index.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 16; i += 1) await Promise.resolve()
}

function errSnap(err: unknown): Record<string, unknown> {
  const r = remoteErrorOf(err)
  if (!r) return { isRemote: false, msg: err instanceof Error ? err.message : String(err) }
  return {
    isRemote: true,
    code: r.code,
    message: r.message,
    details: r.details,
  }
}

function errSnapNoIssues(err: unknown): Record<string, unknown> {
  const r = remoteErrorOf(err)
  if (!r) return { isRemote: false, msg: err instanceof Error ? err.message : String(err) }
  const issues = (r.details as { issues?: Array<{ path?: unknown }> }).issues
  return {
    isRemote: true,
    code: r.code,
    message: r.message,
    issueCount: Array.isArray(issues) ? issues.length : -1,
    firstPath: Array.isArray(issues) && issues.length > 0 ? issues[0]!.path : null,
  }
}

async function catchAsync(fn: () => Promise<unknown>): Promise<unknown> {
  try {
    await fn()
    return undefined
  } catch (err) {
    return err
  }
}

function catchSync(fn: () => unknown): unknown {
  try {
    fn()
    return undefined
  } catch (err) {
    return err
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_credentials_binding_and_validation'
  const ctx = new Context()
  const cc = new CredentialsController(ctx)
  await flush()
  const binding = cc.typertRemote
  const methods = remoteMethods(cc)

  const absentDesc = await catchAsync(() => cc.describe(['DEEPSEEK_API_KEY']))
  const absentSet = await catchAsync(() => cc.set('DEEPSEEK_API_KEY', 'sk-live'))
  const absentUnset = await catchAsync(() => cc.unset('DEEPSEEK_API_KEY'))
  emit(cid, 1, 'binding_and_absent', {
    serviceKey: binding.serviceKey,
    namespace: binding.namespace,
    methods,
    absentDesc: errSnap(absentDesc),
    absentSet: errSnap(absentSet),
    absentUnset: errSnap(absentUnset),
  })

  const store: Record<string, string> = {}
  ctx.provide('credentials', {
    describe: async (ref: string) => ({ configured: ref in store, writable: true }),
    set: async (ref: string, val: string) => { store[ref] = val },
    unset: async (ref: string) => { delete store[ref] },
  } as never)

  const badDesc = await catchAsync(() => cc.describe(['DEEPSEEK_API_KEY', 'not a var']))
  const badSet = await catchAsync(() => cc.set('not a var', 'sk-live'))
  const badUnset = await catchAsync(() => cc.unset('not a var'))
  const emptySet = await catchAsync(() => cc.set('DEEPSEEK_API_KEY', ''))
  const ok64 = Array.from({ length: 64 }, (_u, i) => `REF_${String(i)}`)
  const res64 = await cc.describe(ok64)
  const over65 = await catchAsync(() => cc.describe([...ok64, 'REF_64']))
  emit(cid, 2, 'validation', {
    badDesc: errSnapNoIssues(badDesc),
    badSet: errSnapNoIssues(badSet),
    badUnset: errSnapNoIssues(badUnset),
    emptySet: errSnapNoIssues(emptySet),
    ok64Count: Object.keys(res64).length,
    over65: errSnapNoIssues(over65),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_credentials_describe_write_and_refusal'
  const ctx = new Context()
  const cc = new CredentialsController(ctx)
  const store: Record<string, string> = { DEEPSEEK_API_KEY: 'sk-seeded' }
  let rejectMode: 'none' | 'error' | 'string' | 'plain_msg' | 'plain_no_msg' | 'array' = 'none'
  ctx.provide('credentials', {
    describe: async (ref: string) => {
      if (ref === 'LEAKY_KEY') {
        return {
          configured: true,
          source: 'memory',
          writable: true,
          masked: '•••••',
          value: 'sk-leaked',
          preview: 'sk…ed',
        }
      }
      if (ref in store) {
        return { configured: true, source: 'memory', writable: true }
      }
      return { configured: false, writable: true }
    },
    set: async (ref: string, val: string) => {
      if (rejectMode === 'error') throw new Error('the stored document no longer parses')
      if (rejectMode === 'string') throw 'the store refused'
      if (rejectMode === 'plain_msg') throw { message: 'secret detail' }
      if (rejectMode === 'plain_no_msg') throw { code: 'ERR' }
      if (rejectMode === 'array') throw ['a', 'b']
      store[ref] = val
      return 'sk-should-not-return'
    },
    unset: async (ref: string) => {
      delete store[ref]
      return 'sk-should-not-return'
    },
  } as never)

  const described = await cc.describe(['DEEPSEEK_API_KEY', 'OPENAI_API_KEY', 'LEAKY_KEY'])
  const leakyKeys = Object.keys(described.LEAKY_KEY!)
  const missingKeys = Object.keys(described.OPENAI_API_KEY!)
  emit(cid, 1, 'describe_projection', {
    described,
    leakyKeys,
    missingKeys,
  })

  const setRet = await cc.set('OPENAI_API_KEY', 'sk-new')
  const afterSet = await cc.describe(['OPENAI_API_KEY'])
  const unsetRet = await cc.unset('OPENAI_API_KEY')
  const afterUnset = await cc.describe(['OPENAI_API_KEY'])
  rejectMode = 'error'
  const errRefusal = await catchAsync(() => cc.set('OPENAI_API_KEY', 'sk-secret'))
  rejectMode = 'string'
  const strRefusal = await catchAsync(() => cc.set('OPENAI_API_KEY', 'sk-secret'))
  rejectMode = 'plain_msg'
  const plainMsgRefusal = await catchAsync(() => cc.set('OPENAI_API_KEY', 'sk-secret'))
  rejectMode = 'plain_no_msg'
  const plainNoMsgRefusal = await catchAsync(() => cc.set('OPENAI_API_KEY', 'sk-secret'))
  rejectMode = 'array'
  const arrRefusal = await catchAsync(() => cc.set('OPENAI_API_KEY', 'sk-secret'))
  emit(cid, 2, 'write_and_refusal', {
    setRetIsUndef: setRet === undefined,
    unsetRetIsUndef: unsetRet === undefined,
    afterSet,
    afterUnset,
    errRefusal: errSnap(errRefusal),
    strRefusal: errSnap(strRefusal),
    plainMsgRefusal: errSnap(plainMsgRefusal),
    plainNoMsgRefusal: errSnap(plainNoMsgRefusal),
    arrRefusal: errSnap(arrRefusal),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_settings_binding_describe_and_writes'
  const ctx = new Context()
  const sc = new SettingsController(ctx)
  await flush()
  const methods = remoteMethods(sc).map(m => m.method)
  const hasCreds = ctx.get('credentialsController') !== undefined
  const absentDesc = catchSync(() => sc.describe())
  const absentUpd = await catchAsync(() => sc.update('missing', {}, undefined))
  emit(cid, 1, 'binding_and_absent', {
    namespace: sc.typertRemote.namespace,
    methods,
    hasCreds,
    absentDesc: errSnap(absentDesc),
    absentUpd: errSnap(absentUpd),
  })

  const state: {
    rows: Array<Record<string, unknown>>
    lastRedact: boolean
    vanishAfterWrite: boolean
    writeErr: unknown
  } = {
    rows: [
      {
        ns: 'default-model',
        autoGenerate: true,
        schema: { type: 'object' },
        value: { provider: 'test', model: 'original' },
        base: { provider: 'test', model: 'original' },
        user: { model: 'original' },
        applies: 'live',
        secrets: [{ path: ['apiKey'], set: true }],
        revision: 1,
        extraLeak: 'should-not-appear',
      },
      {
        ns: 'minimal',
        autoGenerate: false,
        schema: {},
        value: {},
        applies: 'restart',
        revision: 0,
      },
    ],
    lastRedact: false,
    vanishAfterWrite: false,
    writeErr: undefined,
  }

  ctx.provide('settings', {
    writable: true,
    describe: (opts: { redactSecrets: boolean }) => {
      state.lastRedact = opts.redactSecrets
      return state.rows
    },
    update: async (ns: string, patch: Record<string, unknown>, expectedRev: number | undefined) => {
      if (state.writeErr !== undefined) throw state.writeErr
      if (state.vanishAfterWrite) {
        state.rows = state.rows.filter(r => r.ns !== ns)
        return
      }
      const row = state.rows.find(r => r.ns === ns)
      if (!row) throw new Error(`unknown namespace: ${ns}`)
      if (expectedRev !== undefined && row.revision !== expectedRev) {
        throw Object.assign(new Error('revision mismatch'), {
          code: 'SETTINGS_CONFLICT',
          expected: expectedRev,
          actual: row.revision,
        })
      }
      row.value = { ...(row.value as Record<string, unknown>), ...patch }
      row.revision = (row.revision as number) + 1
    },
    replace: async (ns: string, section: Record<string, unknown>, _expectedRev: number | undefined) => {
      const row = state.rows.find(r => r.ns === ns)
      if (!row) throw new Error(`unknown namespace: ${ns}`)
      row.value = { provider: 'test', model: 'original', ...section }
      row.revision = (row.revision as number) + 1
    },
    mutate: async (ns: string, ops: Array<{ op: string; path: string[]; value: unknown }>, expectedRev: number | undefined) => {
      const row = state.rows.find(r => r.ns === ns)
      if (!row) throw new Error(`unknown namespace: ${ns}`)
      if (expectedRev !== undefined && row.revision !== expectedRev) {
        throw Object.assign(new Error('revision mismatch'), {
          code: 'SETTINGS_CONFLICT',
          expected: expectedRev,
          actual: row.revision,
        })
      }
      const next = { ...(row.value as Record<string, unknown>) }
      for (const o of ops) {
        if (o.op === 'set' && o.path.length === 1) next[o.path[0]!] = o.value
      }
      row.value = next
      row.revision = (row.revision as number) + 1
    },
    prepareDocument: async () => '/tmp/cordis.patch.yml',
  } as never)

  const desc = sc.describe()
  const minimalKeys = Object.keys(desc.namespaces[1]!)
  const mutated = await sc.mutate('default-model', [{ op: 'set', path: ['model'], value: 'next' }], 1)
  const conflictErr = await catchAsync(() => sc.update('default-model', { model: 'stale' }, 1))
  const missingErr = await catchAsync(() => sc.update('missing', {}, undefined))
  const emptyNsErr = await catchAsync(() => sc.update('', {}, undefined))
  state.writeErr = 'storage unavailable'
  const primErr = await catchAsync(() => sc.update('default-model', {}, undefined))
  state.writeErr = undefined
  const replaced = await sc.replace('default-model', {}, undefined)
  state.vanishAfterWrite = true
  const vanishErr = await catchAsync(() => sc.update('minimal', {}, undefined))
  emit(cid, 2, 'describe_and_writes', {
    lastRedact: state.lastRedact,
    writable: desc.writable,
    hasDocument: desc.hasDocument,
    ns0: desc.namespaces[0],
    minimalKeys,
    mutatedVal: mutated.value,
    mutatedRev: mutated.revision,
    conflictErr: errSnap(conflictErr),
    missingErr: errSnap(missingErr),
    emptyNsErr: errSnapNoIssues(emptyNsErr),
    primErr: errSnap(primErr),
    replacedVal: replaced.value,
    vanishErr: errSnap(vanishErr),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_settings_open_document'
  const ctx = new Context()
  const openedPaths: string[] = []
  let openMode: 'ok' | 'err' | 'err_abort' = 'ok'
  let prepMode: 'ok' | 'err' | 'err_abort' | 'deferred' = 'ok'
  let prepDeferred: { resolve: (v: string) => void } | undefined
  let activeAc = new AbortController()

  ctx.provide('settings', {
    writable: true,
    describe: () => [],
    prepareDocument: () => {
      if (prepMode === 'err') return Promise.reject(new Error('unreadable profile'))
      if (prepMode === 'err_abort') {
        activeAc.abort()
        return Promise.reject(new Error('preparation cancelled'))
      }
      if (prepMode === 'deferred') {
        const d = Promise.withResolvers<string>()
        prepDeferred = d
        return d.promise
      }
      return Promise.resolve('/tmp/cordis.patch.yml')
    },
  } as never)

  const sc = new SettingsController(ctx, {
    openTextFile: async (path: string, _signal: AbortSignal) => {
      openedPaths.push(path)
      if (openMode === 'err') throw new Error('no editor')
      if (openMode === 'err_abort') {
        activeAc.abort()
        throw new Error('opening cancelled')
      }
    },
  })

  const acOk = new AbortController()
  const okRes = await sc.openSettingsDocument(acOk.signal)
  openMode = 'err'
  const openErr = await catchAsync(() => sc.openSettingsDocument(acOk.signal))
  acOk.abort()
  const preAborted = await catchAsync(() => sc.openSettingsDocument(acOk.signal))
  emit(cid, 1, 'open_basic', {
    okRes,
    openedPaths,
    openErr: errSnap(openErr),
    preAborted: errSnap(preAborted),
  })

  openMode = 'ok'
  prepMode = 'err'
  const ac2 = new AbortController()
  const prepErr = await catchAsync(() => sc.openSettingsDocument(ac2.signal))
  prepMode = 'err_abort'
  activeAc = new AbortController()
  const prepErrAbort = await catchAsync(() => sc.openSettingsDocument(activeAc.signal))
  prepMode = 'deferred'
  const ac3 = new AbortController()
  const openedBefore = openedPaths.length
  const pendingP = catchAsync(() => sc.openSettingsDocument(ac3.signal))
  ac3.abort()
  prepDeferred!.resolve('/tmp/late.yml')
  const abortDuringPrep = await pendingP
  openMode = 'err_abort'
  prepMode = 'ok'
  activeAc = new AbortController()
  const abortDuringOpen = await catchAsync(() => sc.openSettingsDocument(activeAc.signal))
  emit(cid, 2, 'open_prepare_edges', {
    prepErr: errSnap(prepErr),
    prepErrAbort: errSnap(prepErrAbort),
    abortDuringPrep: errSnap(abortDuringPrep),
    abortDuringOpen: errSnap(abortDuringOpen),
    openedDelta: openedPaths.length - openedBefore,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
