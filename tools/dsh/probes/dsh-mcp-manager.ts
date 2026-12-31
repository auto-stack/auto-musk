// Behavioral trace probe for PLAN-254 (`@deepseek-ai/dsh-mcp-manager`).
import { Context } from './rc/vendor/cordis/src/index.ts'
import McpServerManager from './rc/packages/mcp/mcp-manager/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeConfig(servers: Record<string, unknown>) {
  const parsed = McpServerManager.Config({ servers } as never)
  return parsed
}

async function main(): Promise<void> {
  // Case 1: validation errors (invalid name, missing command, cross-transport field)
  let badName = false
  try { new McpServerManager(new Context(), makeConfig({ 'bad name!': { transport: 'stdio', command: 'node' } })) } catch (e) {
    badName = String(e).includes('server name must match')
  }
  let missingCmd = false
  try { new McpServerManager(new Context(), makeConfig({ demo: { transport: 'stdio' } })) } catch (e) {
    missingCmd = String(e).includes('a stdio server requires "command"')
  }
  let crossField = false
  try { new McpServerManager(new Context(), makeConfig({ demo: { transport: 'stdio', command: 'node', url: 'http://x' } })) } catch (e) {
    crossField = String(e).includes('"url" is not a stdio field')
  }
  let missingUrl = false
  try { new McpServerManager(new Context(), makeConfig({ demo: { transport: 'streamable-http' } })) } catch (e) {
    missingUrl = String(e).includes('a streamable-http server requires "url"')
  }
  emit('case_1_validation', 1, 'stdio_errors', { badName, missingCmd, crossField })
  emit('case_1_validation', 2, 'http_errors', { missingUrl })
  console.log('CASE_PASS|case_1_validation')

  // Case 2: list() initial disabled/connecting views + duplicate registration rejection + valid register/unregister
  const ctx2 = new Context()
  const mgr = new McpServerManager(ctx2, makeConfig({
    off: { transport: 'stdio', command: 'node', enabled: false },
    on: { transport: 'streamable-http', url: 'http://127.0.0.1:1/mcp', enabled: true },
  }))
  const listBefore = mgr.list()
  let dupRejected = false
  try { mgr.register('off', { transport: 'stdio', command: 'node' }) } catch (e) {
    dupRejected = String(e).includes('is already configured or registered')
  }
  const disposeReg = mgr.register('dyn', { transport: 'stdio', command: 'node' })
  const countWithReg = mgr.list().length
  const dynEntry = mgr.list().find(v => v.name === 'dyn')
  disposeReg()
  const countAfterUnreg = mgr.list().length
  emit('case_2_list_and_register', 1, 'initial_list', {
    count: listBefore.length,
    firstName: listBefore[0]?.name,
    firstState: listBefore[0]?.status.state,
    secondName: listBefore[1]?.name,
    secondState: listBefore[1]?.status.state,
  })
  emit('case_2_list_and_register', 2, 'duplicate_guard', {
    dupRejected,
    countWithReg,
    dynState: dynEntry?.status.state,
    countAfterUnreg,
  })
  console.log('CASE_PASS|case_2_list_and_register')

  // Case 3: unknown restart and probe rejections + disposed guards after plugin fiber dispose
  const ctx3 = new Context()
  ctx3.provide('tools', {} as never)
  const mgrFiber = ctx3.plugin(McpServerManager, {
    servers: {
      off: { transport: 'stdio', command: 'node', enabled: false },
    },
  })
  await mgrFiber.await()
  const mgr3 = ctx3.mcpManager
  let restartUnknown = false
  try { await mgr3.restart('nope') } catch (e) {
    restartUnknown = String(e).includes('unknown server "nope" — it is neither configured nor registered')
  }
  let probeUnknown = false
  try { await mgr3.probe('nope') } catch (e) {
    probeUnknown = String(e).includes('unknown server "nope"')
  }
  await mgrFiber.dispose()
  let restartStopped = false
  try { await mgr3.restart('off') } catch (e) {
    restartStopped = String(e).includes('the manager is disposed')
  }
  let probeStopped = false
  try { await mgr3.probe('off') } catch (e) {
    probeStopped = String(e).includes('the manager is disposed')
  }
  emit('case_3_restart_and_probe', 1, 'restart_unknown', { restartUnknown, restartStopped })
  emit('case_3_restart_and_probe', 2, 'probe_unknown', { probeUnknown, probeStopped })
  await ctx3.fiber.dispose()
  console.log('CASE_PASS|case_3_restart_and_probe')
}

await main()
console.log('ALL_SPEC_PASS|3')
