import { Context } from '@deepseek-ai/cordis'
import * as NativeToolExecutor from '@deepseek-ai/dsh-tool-executor-native'
import { createScope } from '@deepseek-ai/dsh-scope'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import { PtcRuntime } from '@deepseek-ai/dsh-ptc-runtime'
import type { PtcRunRequest, PtcRunResult, PtcRunSpec } from '@deepseek-ai/dsh-ptc-runtime'
import ToolRuntime, { RUN_CODE_NAME, defineTool } from '@deepseek-ai/dsh-tools'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { SessionId } from '@deepseek-ai/dsh-session'
import { apply, Config, inject, name } from './rc/packages/core/agent-tool-presentation/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

class StubRuntime extends PtcRuntime {
  readonly language = 'typescript'
  readonly isolation = 'stub'

  resolve(request: PtcRunRequest): PtcRunSpec {
    return {
      ...request,
      cwd: request.cwd ?? process.cwd(),
      timeoutMs: request.timeoutMs ?? 120_000,
    }
  }

  run(_request: PtcRunRequest): Promise<PtcRunResult> {
    return Promise.resolve({ logs: [] })
  }
}

async function host(options: { runtime?: boolean } = {}): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(SystemPrompt, {})
  await ctx.plugin(ToolRuntime)
  await ctx.plugin(NativeToolExecutor)
  if (options.runtime !== false) await ctx.plugin(StubRuntime)
  ctx.tools.register(defineTool({
    name: 'echo',
    description: 'Echo tool.',
    parameters: { value: { type: 'string', required: true } },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    execute: args => Promise.resolve(args.value),
  }))
  return ctx
}

async function mount(ctx: Context, config: Config, id = 'agent') {
  const agent = { id: SessionId(id) } as Agent
  let inner!: Context
  const fiber = ctx.plugin(Object.assign((hostCtx: Context) => {
    inner = createScope(hostCtx, agent).ctx
  }, { inject: ['tools', 'systemPrompt'] }))
  await fiber.await()
  const row = inner.plugin({ name, inject: [...inject], Config, apply }, config)
  await row.await()
  return { agent, fiber, row }
}

function throwsConfig(raw: unknown): boolean {
  try {
    Config(raw as Config)
    return false
  } catch {
    return true
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_config_and_metadata'
  emit(id, 1, 'metadata', {
    name,
    inject: [...inject],
    has_apply: typeof apply === 'function',
    has_config: typeof Config === 'function',
  })
  emit(id, 2, 'config_validation', {
    native_ok: !throwsConfig({ mode: 'native' }),
    ptc_ok: !throwsConfig({ mode: 'ptc' }),
    both_rejected: throwsConfig({ mode: 'both' }),
    empty_obj_rejected: throwsConfig({}),
    missing_rejected: throwsConfig(undefined),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_scoped_isolation_ptc_and_native'
  const ctx = await host()
  try {
    const coded = await mount(ctx, { mode: 'ptc' }, 'coded')
    const plain = await mount(ctx, { mode: 'native' }, 'plain')
    const codedAssembly = await ctx.systemPrompt.assemble({ scope: coded.agent })
    const plainAssembly = await ctx.systemPrompt.assemble({ scope: plain.agent })
    const codedSdk = codedAssembly.sections.find(s => s.name === 'tools:sdk')?.text ?? ''
    emit(id, 1, 'scoped_assemblies', {
      coded_tools: codedAssembly.tools.map(t => t.name),
      coded_has_sdk_echo: codedSdk.includes('echo'),
      coded_run_code_match: codedAssembly.tools.length === 1 && codedAssembly.tools[0]?.name === RUN_CODE_NAME,
      plain_tools: plainAssembly.tools.map(t => t.name),
      plain_has_sdk: plainAssembly.sections.some(s => s.name === 'tools:sdk'),
    })
    const hostAssembly = await ctx.systemPrompt.assemble({})
    emit(id, 2, 'host_assembly', {
      host_tools: hostAssembly.tools.map(t => t.name),
      host_has_sdk: hostAssembly.sections.some(s => s.name === 'tools:sdk'),
    })
  } finally {
    await ctx.fiber.dispose()
  }
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_dispose_unloads_selected_scope'
  const ctx = await host()
  try {
    const { agent, row } = await mount(ctx, { mode: 'ptc' })
    const before = await ctx.systemPrompt.assemble({ scope: agent })
    emit(id, 1, 'before_dispose', {
      tools: before.tools.map(t => t.name),
      has_sdk: before.sections.some(s => s.name === 'tools:sdk'),
    })
    await row.dispose()
    let rejected = false
    let hasUnavailableMsg = false
    try {
      await ctx.systemPrompt.assemble({ scope: agent })
    } catch (err) {
      rejected = true
      hasUnavailableMsg = err instanceof Error && err.message.includes('selected tool executor is unavailable')
    }
    emit(id, 2, 'after_dispose', {
      rejected,
      has_unavailable_msg: hasUnavailableMsg,
    })
  } finally {
    await ctx.fiber.dispose()
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_waits_for_runtime_and_activates'
  const ctx = await host({ runtime: false })
  try {
    const { agent, row } = await mount(ctx, { mode: 'ptc' })
    const waiting = await ctx.systemPrompt.assemble({ scope: agent })
    emit(id, 1, 'waiting_for_runtime', {
      runtime_undefined: row.ctx.get('ptcRuntime') === undefined,
      tools: waiting.tools.map(t => t.name),
      has_sdk: waiting.sections.some(s => s.name === 'tools:sdk'),
    })
    await ctx.plugin(StubRuntime)
    const active = await ctx.systemPrompt.assemble({ scope: agent })
    const activeSdk = active.sections.find(s => s.name === 'tools:sdk')?.text ?? ''
    emit(id, 2, 'after_runtime_arrives', {
      runtime_defined: row.ctx.get('ptcRuntime') !== undefined,
      tools: active.tools.map(t => t.name),
      has_sdk_echo: activeSdk.includes('echo'),
    })
  } finally {
    await ctx.fiber.dispose()
  }
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
