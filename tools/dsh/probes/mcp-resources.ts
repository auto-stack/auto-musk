import { renderResourceResult } from './rc/packages/mcp/mcp-resources/src/render.ts'
import McpResourceRuntime from './rc/packages/mcp/mcp-resources/src/index.ts'

function emit(case_id: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: case_id, step, op, ...payload }))
}

function tryMsg(fn: () => unknown): string {
  try {
    fn()
    return 'ok'
  } catch (e: unknown) {
    return e instanceof Error ? e.message : String(e)
  }
}

function makeMockCtx(failAt?: string): { ctx: any; toolsMap: Map<string, any>; spState: { section?: any } } {
  const toolsMap = new Map<string, any>()
  const spState: { section?: any } = {}
  const sp = {
    getSectionOrder: () => 42,
    section: (sec: any) => { spState.section = sec },
  }
  const ctx: any = {
    reflect: { provide() {} },
    tools: {
      register: (toolDef: any) => {
        if (failAt === toolDef.name) {
          throw new Error(`register failed at ${toolDef.name}`)
        }
        toolsMap.set(toolDef.name, toolDef)
        return () => { toolsMap.delete(toolDef.name) }
      },
    },
    inject: (_deps: string[], cb: (inner: any) => void) => cb({ systemPrompt: sp }),
    effect: (fn: () => any) => {
      const disposers: Array<(() => void) | undefined> = []
      try {
        const res = fn()
        if (res && typeof res.next === 'function') {
          while (true) {
            const ir = res.next()
            if (ir.done) break
            disposers.push(ir.value)
          }
        } else {
          disposers.push(res)
        }
      } catch (err) {
        for (let i = disposers.length - 1; i >= 0; i -= 1) {
          disposers[i]?.()
        }
        throw err
      }
      return () => {
        for (let i = disposers.length - 1; i >= 0; i -= 1) {
          disposers[i]?.()
        }
      }
    },
  }
  return { ctx, toolsMap, spState }
}

function makeProvider(tag: string, reqs: any[]): any {
  return {
    request(req: any) {
      reqs.push({ tag, req })
      return { from: tag, req }
    },
  }
}

function toolCsv(toolsMap: Map<string, any>): string {
  return `${toolsMap.size}:${toolsMap.has('list_mcp_resources')}:${toolsMap.has('list_mcp_resource_templates')}:${toolsMap.has('read_mcp_resource')}`
}

function case1(): void {
  const id = 'case_1_v01_render_binary_and_text'
  const blocks: any = renderResourceResult('docs', {
    contents: [
      { uri: 'file:///a.txt', text: 'hello' },
      { uri: 'file:///b.bin', blob: 'YWJjZA==' },
    ],
  })
  const text: string = blocks[0].text
  emit(id, 1, 'render_blob', { type: blocks[0].type, text })
  const b2: any = renderResourceResult('alpha', { resources: [] })
  emit(id, 2, 'render_plain', { text: b2[0].text, hasBlob: text.includes('YWJjZA==') })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_v02_register_tools_and_lifecycle'
  const w = makeMockCtx()
  const rt = new McpResourceRuntime(w.ctx)
  const reqs: any[] = []
  const before = toolCsv(w.toolsMap)
  const d1 = rt.register('beta', makeProvider('beta-p', reqs))
  const d2 = rt.register('alpha', makeProvider('alpha-p', reqs))
  const afterReg = toolCsv(w.toolsMap)
  const sec = w.spState.section
  const pText = sec.text({ scope: undefined })
  emit(id, 1, 'register_shared', {
    before,
    afterReg,
    secName: sec.name,
    interp: sec.interpolate,
    order: sec.order,
    prompt: pText,
  })
  d1()
  const mid = toolCsv(w.toolsMap)
  const pMid = sec.text({ scope: undefined })
  d2()
  const afterAll = toolCsv(w.toolsMap)
  const pEmpty = sec.text({ scope: undefined })
  emit(id, 2, 'dispose_shared', {
    mid,
    afterAll,
    midHasAlpha: pMid.includes('alpha'),
    midHasBeta: pMid.includes('beta'),
    emptyPrompt: pEmpty,
  })
  console.log(`CASE_PASS|${id}`)
}

async function tryAsyncMsg(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn()
    return 'ok'
  } catch (e: unknown) {
    return e instanceof Error ? e.message : String(e)
  }
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_tool_routing_and_errors'
  const w = makeMockCtx()
  const rt = new McpResourceRuntime(w.ctx)
  const reqs: any[] = []
  rt.register('docs', makeProvider('docs-p', reqs))
  const exec: any = { agent: undefined }
  const r1: any = await w.toolsMap.get('list_mcp_resources').execute({ server: 'docs' }, exec)
  const r2: any = await w.toolsMap.get('list_mcp_resource_templates').execute({ server: 'docs', cursor: 'c2' }, exec)
  const r3: any = await w.toolsMap.get('read_mcp_resource').execute({ server: 'docs', uri: 'doc://1' }, exec)
  emit(id, 1, 'route_ops', {
    m1: r1.req.method,
    hasC1: Object.prototype.hasOwnProperty.call(r1.req, 'cursor'),
    m2: r2.req.method,
    c2: r2.req.cursor,
    m3: r3.req.method,
    u3: r3.req.uri,
  })
  emit(id, 2, 'route_errors', {
    dupErr: tryMsg(() => rt.register('docs', makeProvider('docs-p2', reqs))),
    missErr: await tryAsyncMsg(() => w.toolsMap.get('list_mcp_resources').execute({ server: 'missing' }, exec)),
  })
  console.log(`CASE_PASS|${id}`)
}

function case4(): void {
  const id = 'case_4_v04_partial_rollback_and_parallel_safe'
  const w = makeMockCtx('read_mcp_resource')
  const rt = new McpResourceRuntime(w.ctx)
  const reqs: any[] = []
  const regErr = tryMsg(() => rt.register('docs', makeProvider('p', reqs)))
  emit(id, 1, 'rollback', {
    failed: regErr.includes('read_mcp_resource'),
    afterRollback: toolCsv(w.toolsMap),
  })
  const w2 = makeMockCtx()
  const rt2 = new McpResourceRuntime(w2.ctx)
  rt2.register('docs', makeProvider('p2', reqs))
  emit(id, 2, 'concurrency_safe', {
    c1: w2.toolsMap.get('list_mcp_resources').isConcurrencySafe({ server: 'docs' }),
    c2: w2.toolsMap.get('list_mcp_resource_templates').isConcurrencySafe({ server: 'docs' }),
    c3: w2.toolsMap.get('read_mcp_resource').isConcurrencySafe({ server: 'docs', uri: 'doc://1' }),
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
