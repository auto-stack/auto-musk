import { Context } from '@deepseek-ai/cordis'
import Storage, {
  BackendRegistry,
  StorageError,
  UNIT_NAME_RE,
  storageBackendServiceKey,
} from '@deepseek-ai/dsh-storage'
import type { StorageBackend } from '@deepseek-ai/dsh-storage'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function captureErrObj(err: unknown): Record<string, unknown> {
  const e = err as { name?: string; code?: string; message?: string }
  return {
    isStorageError: err instanceof StorageError,
    name: e.name ?? '',
    code: e.code ?? '',
    message: e.message ?? '',
  }
}

const fakeBackend = (label: string): StorageBackend & { label: string } => ({
  label,
  close: async () => {},
})

async function case1(): Promise<void> {
  const c = 'case_1_v01_error_and_unit_name_re'
  const err = new StorageError('version-mismatch', 'bad version', { cause: { detail: 'disk full' } })
  trace(c, 1, 'storage_error_contract', {
    codes: [
      'backend-not-found',
      'form-not-mounted',
      'duplicate-backend',
      'duplicate-mount',
      'version-mismatch',
      'malformed-medium',
      'unknown-state',
      'closed',
    ],
    name: err.name,
    code: err.code,
    message: err.message,
    causeDetail: (err.cause as { detail: string }).detail,
    isStorageError: err instanceof StorageError,
  })
  trace(c, 2, 'unit_name_and_service_keys', {
    pattern: UNIT_NAME_RE.source,
    validFlags: [
      UNIT_NAME_RE.test('settings'),
      UNIT_NAME_RE.test('a_1_z'),
      UNIT_NAME_RE.test(''),
      UNIT_NAME_RE.test('1abc'),
      UNIT_NAME_RE.test('Bad'),
      UNIT_NAME_RE.test('a-b'),
      UNIT_NAME_RE.test('_priv'),
    ],
    keyJson: storageBackendServiceKey('json'),
    keyTenant: storageBackendServiceKey('tenant-a'),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_backend_registry_lifecycle'
  const reg = new BackendRegistry()
  const bJson = fakeBackend('json')
  const bSql = fakeBackend('sqlite')

  let missEmpty: Record<string, unknown> = {}
  try {
    reg.get('json')
  } catch (err) {
    missEmpty = captureErrObj(err)
  }

  const dJson = reg.register('json', bJson)
  reg.register('sqlite', bSql)
  const resolvedSame = reg.get('json') === bJson
  const namesBoth = reg.names()
  trace(c, 1, 'register_get_names', { missEmpty, resolvedSame, namesBoth })

  let dupErr: Record<string, unknown> = {}
  try {
    reg.register('json', fakeBackend('dup'))
  } catch (err) {
    dupErr = captureErrObj(err)
  }
  dJson()
  const namesAfter = reg.names()
  let missAfter: Record<string, unknown> = {}
  try {
    reg.get('json')
  } catch (err) {
    missAfter = captureErrObj(err)
  }
  trace(c, 2, 'duplicate_and_dispose', { dupErr, namesAfter, missAfter })
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_storage_service_and_forms'
  const ctx = new Context()
  await ctx.plugin(Storage)
  const facility = { marker: true }
  const disposeForm = ctx.storage.mount('domain' as never, facility as never)
  const formSame = ctx.storage.form('domain' as never) === (facility as never)
  const domainSame = ctx.storage.domain === (facility as never)
  let dupErr: Record<string, unknown> = {}
  try {
    ctx.storage.mount('domain' as never, facility as never)
  } catch (err) {
    dupErr = captureErrObj(err)
  }
  trace(c, 1, 'mount_form_and_domain', {
    isInstance: ctx.storage instanceof Storage,
    formSame,
    domainSame,
    dupErr,
  })

  disposeForm()
  let formMiss: Record<string, unknown> = {}
  try {
    ctx.storage.form('domain' as never)
  } catch (err) {
    formMiss = captureErrObj(err)
  }
  let domainMiss: Record<string, unknown> = {}
  try {
    void ctx.storage.domain
  } catch (err) {
    domainMiss = captureErrObj(err)
  }
  trace(c, 2, 'unmount_throws_form_not_mounted', { formMiss, domainMiss })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_stale_disposer_isolation'
  const ctx = new Context()
  await ctx.plugin(Storage)
  const first = { tag: 'first' }
  const second = { tag: 'second' }
  const staleMount = ctx.storage.mount('domain' as never, first as never)
  staleMount()
  ctx.storage.mount('domain' as never, second as never)
  staleMount()
  trace(c, 1, 'stale_mount_disposer', {
    domainTag: (ctx.storage.domain as unknown as { tag: string }).tag,
    formSameSecond: ctx.storage.form('domain' as never) === (second as never),
  })

  const bA = fakeBackend('a')
  const bB = fakeBackend('b')
  const staleReg = ctx.storage.backend.register('json', bA)
  staleReg()
  ctx.storage.backend.register('json', bB)
  staleReg()
  const active = ctx.storage.backend.get('json') as StorageBackend & { label: string }
  trace(c, 2, 'stale_backend_disposer', {
    backendLabel: active.label,
    backendSameB: active === bB,
    names: ctx.storage.backend.names(),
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
