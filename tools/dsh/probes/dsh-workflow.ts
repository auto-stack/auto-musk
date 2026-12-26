import { Context } from './rc/vendor/cordis/src/index.ts'
import WorkflowEngineDefault, {
  WorkflowEngine,
  WorkflowError,
  WorkflowRunId,
  isFatalWorkflowError,
  type WorkflowRun,
  type WorkflowRunInfo,
  type WorkflowStartRequest,
} from './rc/packages/workflow/workflow/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

class StubEngine extends WorkflowEngine {
  start(_request: WorkflowStartRequest): WorkflowRun {
    throw new Error('not under test')
  }
  emit(name: Parameters<WorkflowEngine['emitWorkflowEvent']>[0], ...args: unknown[]): void {
    this.emitWorkflowEvent(name, ...args)
  }
}

const INFO: WorkflowRunInfo = { id: WorkflowRunId('run-1'), meta: { name: 'w', description: 'd' } }

async function case1(): Promise<void> {
  const id = 'case_1_brand_and_workflow_error'
  const fatalErr = new WorkflowError('cap hit', 'AGENT_CAP')
  const softErr = new WorkflowError('advisory', 'ITEM_CAP', { fatal: false })
  emit(id, 1, 'error_fields', {
    run_id: WorkflowRunId('abc'),
    fatal_name: fatalErr.name,
    fatal_code: fatalErr.code,
    fatal_flag: fatalErr.fatal,
    soft_flag: softErr.fatal,
  })
  emit(id, 2, 'is_fatal_checks', {
    fatal_true: isFatalWorkflowError(fatalErr),
    soft_false: isFatalWorkflowError(softErr),
    plain_error_false: isFatalWorkflowError(new Error('plain')),
    string_false: isFatalWorkflowError('string'),
    spoof_false: isFatalWorkflowError({ name: 'WorkflowError', fatal: true }),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_mount_dispose_and_default'
  const ctx = new Context()
  const fiber = await ctx.plugin(StubEngine)
  const svc = ctx.get('workflowEngine')
  emit(id, 1, 'mounted', {
    present: svc !== undefined,
    is_instance: svc instanceof StubEngine,
    default_matches: WorkflowEngineDefault === WorkflowEngine,
  })
  await fiber.dispose()
  emit(id, 2, 'disposed', {
    present: ctx.get('workflowEngine') !== undefined,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_emit_payload_tuple'
  const ctx = new Context()
  await ctx.plugin(StubEngine)
  const seen: unknown[][] = []
  ctx.on('workflow/log', (info, message) => { seen.push([info, message]) })
  ctx.on('workflow/agent-start', (info, agent) => { seen.push([info, agent]) })
  const engine = ctx.workflowEngine as StubEngine
  engine.emit('workflow/start', INFO)
  engine.emit('workflow/log', INFO, 'hello')
  engine.emit('workflow/agent-start', INFO, { seq: 1, label: 'l', childId: 'c' })
  emit(id, 1, 'dispatched_events', { seen })
  emit(id, 2, 'info_meta', { id: INFO.id, name: INFO.meta.name })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_listener_failure_containment'
  const ctx = new Context()
  await ctx.plugin(StubEngine)
  const warnings: string[] = []
  const origWarn = ctx.logger.warn.bind(ctx.logger)
  ctx.logger.warn = ((msg: unknown) => {
    warnings.push(String(msg))
    return ctx.logger
  }) as typeof ctx.logger.warn
  const reached: string[] = []
  ctx.on('workflow/phase', () => { throw new Error('bad listener') })
  ctx.on('workflow/phase', () => { throw { toString: () => { throw new Error('coercion trap') } } })
  ctx.on('workflow/phase', (_info, title) => { reached.push(title) })
  const engine = ctx.workflowEngine as StubEngine
  engine.emit('workflow/phase', INFO, 'Scan')
  emit(id, 1, 'sync_and_unrenderable_containment', {
    reached,
    warn_count: warnings.length,
    saw_threw: warnings.some((w) => w.includes('workflow/phase listener threw')),
    saw_unrenderable: warnings.some((w) => w.includes('[unrenderable thrown value]')),
  })

  warnings.length = 0
  const reached2: string[] = []
  ctx.on('workflow/agent-start', async () => { throw new Error('async observer failed') })
  ctx.on('workflow/agent-start', (_info, agent) => { reached2.push(agent.label) })
  engine.emit('workflow/agent-start', INFO, { seq: 1, label: 'original', childId: 'c' })
  await Promise.resolve()
  await Promise.resolve()
  ctx.logger.warn = origWarn
  emit(id, 2, 'async_rejection_containment', {
    reached: reached2,
    saw_rejected: warnings.some((w) => w.includes('listener rejected')),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

void main()
