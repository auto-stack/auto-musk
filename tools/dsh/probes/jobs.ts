import { Context } from '@deepseek-ai/cordis'
import { HarnessError } from '@deepseek-ai/dsh-error'
import JobRegistry, { JOB_ERROR_CODES, JobError, JobId } from '@deepseek-ai/dsh-jobs'

function emit(case_id: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: case_id, step, op, ...payload }))
}

function makeStubClass(state: { jobs: any[]; kills: any[]; failId?: string }): any {
  return class StubJobs extends JobRegistry {
    readonly events: any = { subscribe: () => () => {} }
    start(): any { return JobId('bash-0') }
    list(): any[] { return state.jobs }
    get(): any { throw new Error('unused') }
    read(): any { throw new Error('unused') }
    readAt(): any { throw new Error('unused') }
    kill(id: any, owner: any, reason: any): any {
      state.kills.push({ id, owner, reason })
      if (state.failId === id) throw new Error('producer refused')
      return 'requested'
    }
    async wait(): Promise<any> { throw new Error('unused') }
    remove(): void {}
    attachController(): () => void { return () => {} }
  }
}

function case1(): void {
  const id = 'case_1_v01_brand_and_job_error_codes'
  const bid = JobId('bash-0123456789abcdef')
  const err = new JobError('limit reached', 'JOB_LIMIT_REACHED', { cause: { why: 'cap' } })
  emit(id, 1, 'brand_and_codes', {
    id: bid,
    count: JOB_ERROR_CODES.length,
    first: JOB_ERROR_CODES[0],
    last: JOB_ERROR_CODES[6],
  })
  emit(id, 2, 'job_error', {
    name: err.name,
    code: err.code,
    isJobErr: err instanceof JobError,
    isHarnessErr: err instanceof HarnessError,
    hasCause: Object.prototype.hasOwnProperty.call(err, 'cause'),
    baseOk: new HarnessError('m', 'JOB_NOT_FOUND').name === 'HarnessError',
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_v02_direct_seam_load_fence'
  const ctx = new Context()
  let errMsg = 'ok'
  try {
    // @ts-expect-error direct instantiation of abstract seam
    new JobRegistry(ctx)
  } catch (e: unknown) {
    errMsg = e instanceof Error ? e.message : String(e)
  }
  emit(id, 1, 'direct_load', { threw: errMsg !== 'ok', msg: errMsg })
  emit(id, 2, 'fence_ctx', { emptyAfter: ctx.get('jobs') === undefined })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_archive_activity_filtering'
  const jobs = [
    { id: 'j-run', label: 'build', owner: 's1', status: 'running' },
    { id: 'j-stop', label: 'lint', owner: 's1', status: 'stopping' },
    { id: 'j-done', label: 'test', owner: 's1', status: 'completed' },
    { id: 'j-unowned', label: 'bg', status: 'running' },
    { id: 'j-foreign', label: 'other', owner: 's2', status: 'running' },
  ]
  const state = { jobs, kills: [] as any[] }
  const listeners = new Map<string, any>()
  const ctx: any = {
    reflect: { provide() {} },
    logger: { warn() {} },
    on: (name: string, fn: any) => listeners.set(name, fn),
  }
  const Cls = makeStubClass(state)
  new Cls(ctx)
  const act = listeners.get('workspace/session-activity')
  const res1 = await act({ sessionId: 's1' }, async () => [{ kind: 'other', items: [] }])
  emit(id, 1, 'activity_s1', {
    len: res1.length,
    kind: res1[0].kind,
    ids: [res1[0].items[0].id, res1[0].items[1].id],
    nextKind: res1[1].kind,
  })
  const res2 = await act({ sessionId: 's3' }, async () => [])
  emit(id, 2, 'activity_s3', { len: res2.length })
  console.log(`CASE_PASS|${id}`)
}

function case4(): void {
  const id = 'case_4_v04_archive_stop_kills_and_isolates_errors'
  const jobs = [
    { id: 'j-bad', label: 'bad', owner: 's1', status: 'running' },
    { id: 'j-good', label: 'good', owner: 's1', status: 'stopping' },
    { id: 'j-done', label: 'done', owner: 's1', status: 'failed' },
  ]
  const state = { jobs, kills: [] as any[], failId: 'j-bad' }
  const listeners = new Map<string, any>()
  const warnings: string[] = []
  const ctx: any = {
    reflect: { provide() {} },
    logger: { warn: (m: string) => warnings.push(m) },
    on: (name: string, fn: any) => listeners.set(name, fn),
  }
  const Cls = makeStubClass(state)
  new Cls(ctx)
  listeners.get('workspace/session-stop')({ sessionId: 's1' })
  emit(id, 1, 'stop_kills', {
    killCount: state.kills.length,
    k0: state.kills[0].id,
    k1: state.kills[1].id,
    reason: state.kills[1].reason,
  })
  emit(id, 2, 'stop_warns', {
    warnCount: warnings.length,
    warnHasBad: warnings[0] === 'jobs: killing "j-bad" for an archived Session failed: Error: producer refused',
  })
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  case1()
  case2()
  await case3()
  case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
