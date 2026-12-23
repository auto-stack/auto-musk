import { Context } from '@deepseek-ai/cordis'
import { SystemPrompt } from '@deepseek-ai/dsh-system-prompt'
import { ToolRuntime, type ToolDefinition, type ToolBatchInput } from '@deepseek-ai/dsh-tools'
import { NativeToolExecutor, apply, inject, name } from '@deepseek-ai/dsh-tool-executor-native'
import { ToolCallId } from '@deepseek-ai/dsh-llm'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeTextTool(
  toolName: string,
  executeFn: (args: Record<string, unknown>) => Promise<string>,
  opts?: {
    timeoutMs?: number
    deferLoading?: boolean
    isConcurrencySafe?: () => boolean
  },
): ToolDefinition {
  const def: ToolDefinition = {
    name: toolName,
    description: `desc:${toolName}`,
    parameters: {
      type: 'object',
      properties: { v: { type: 'string' } },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    execute: executeFn,
  }
  if (opts?.timeoutMs !== undefined) def.timeoutMs = opts.timeoutMs
  if (opts?.deferLoading !== undefined) def.deferLoading = opts.deferLoading
  if (opts?.isConcurrencySafe !== undefined) def.isConcurrencySafe = opts.isConcurrencySafe
  return def
}

function firstText(msg: { content: readonly { type: string; text?: string }[] }): string {
  const b = msg.content[0]
  return b && b.type === 'text' ? (b.text ?? '') : ''
}

async function makeHost(): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  return ctx
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_plugin_metadata_and_apply'
  emit(id, 1, 'meta', { name, inject: [...inject] })

  const ctx = await makeHost()
  apply(ctx)
  let dupErr = 'NONE'
  try {
    ctx.tools.setExecutor(new NativeToolExecutor(ctx))
  } catch (err) {
    dupErr = err instanceof Error ? err.message : String(err)
  }
  ctx.tools.register(makeTextTool('ping', async (a) => `pong:${String(a.v ?? '')}`))
  const resolved = ctx.tools.schemas()
  emit(id, 2, 'apply', { dup_err: dupErr, has_schemas: Array.isArray(resolved), schema_count: resolved.length })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_describe_projects_schemas_non_strict'
  const ctx = await makeHost()
  const exec = new NativeToolExecutor(ctx)
  const tool = makeTextTool('alpha', async (a) => String(a.v ?? ''), {
    timeoutMs: 500,
    deferLoading: true,
  })
  const desc = exec.describe([tool])
  const s0 = desc.schemas[0]!
  const keys = Object.keys(s0).sort()
  emit(id, 1, 'describe', { count: desc.schemas.length, name: s0.name, description: s0.description, keys })
  emit(id, 2, 'ref_identity', {
    same_params_ref: s0.parameters === tool.parameters,
    has_execute: 'execute' in s0,
    has_timeout: 'timeoutMs' in s0,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_execute_batch_default_and_custom_parallel'
  const ctx = await makeHost()
  let active = 0
  let maxActive = 0
  ctx.tools.register(
    makeTextTool(
      'work',
      async (a) => {
        active += 1
        if (active > maxActive) maxActive = active
        for (let k = 0; k < 16; k += 1) {
          await Promise.resolve()
        }
        active -= 1
        return `ok:${String(a.v ?? '')}`
      },
      { isConcurrencySafe: () => true },
    ),
  )

  const makeInput = (signal: AbortSignal): ToolBatchInput => ({
    calls: [
      { type: 'tool-call', id: ToolCallId('c1'), name: 'work', arguments: '{"v":"one"}' },
      { type: 'tool-call', id: ToolCallId('c2'), name: 'work', arguments: '{"v":"two"}' },
    ],
    signal,
  })

  const execDefault = new NativeToolExecutor(ctx)
  const ac1 = new AbortController()
  const r1 = await execDefault.execute(makeInput(ac1.signal))
  const dMax = maxActive
  const dTexts = r1.results.map((r) => firstText(r.result))
  emit(id, 1, 'default_parallel', { max_active: dMax, results: dTexts })

  active = 0
  maxActive = 0
  const execSerial = new NativeToolExecutor(ctx, () => 1)
  const ac2 = new AbortController()
  const r2 = await execSerial.execute(makeInput(ac2.signal))
  const sMax = maxActive
  const sTexts = r2.results.map((r) => firstText(r.result))
  emit(id, 2, 'custom_parallel_1', { max_active: sMax, results: sTexts })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_execute_batch_error_and_abort'
  const ctx = await makeHost()
  let dispatched = 0
  ctx.tools.register(
    makeTextTool('echo', async (a) => {
      dispatched += 1
      return `echo:${String(a.v ?? '')}`
    }),
  )
  const exec = new NativeToolExecutor(ctx)
  const ac1 = new AbortController()
  const r1 = await exec.execute({
    calls: [
      { type: 'tool-call', id: ToolCallId('e1'), name: 'missing', arguments: '{}' },
      { type: 'tool-call', id: ToolCallId('e2'), name: 'echo', arguments: '{"v":"hi"}' },
    ],
    signal: ac1.signal,
  })
  emit(id, 1, 'missing_and_ok', {
    flags: r1.results.map((r) => Boolean(r.result.isError)),
    ids: r1.results.map((r) => r.callId),
    second_text: firstText(r1.results[1]!.result),
    dispatched,
  })

  dispatched = 0
  const ac2 = new AbortController()
  ac2.abort()
  const r2 = await exec.execute({
    calls: [{ type: 'tool-call', id: ToolCallId('a1'), name: 'echo', arguments: '{"v":"skip"}' }],
    signal: ac2.signal,
  })
  emit(id, 2, 'pre_aborted', {
    is_error: Boolean(r2.results[0]!.result.isError),
    text: firstText(r2.results[0]!.result),
    dispatched,
  })
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
