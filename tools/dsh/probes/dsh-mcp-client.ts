// Behavioral trace probe for PLAN-253 (`@deepseek-ai/dsh-mcp-client` Slice 2/2).
import {
  inject,
  name,
  resolveReconnectPolicy,
} from './rc/packages/mcp/mcp-client/src/index.ts'
import { publicToolName } from './rc/packages/mcp/mcp-client/src/tools.ts'
import { probeServer } from './rc/packages/mcp/mcp-client/src/probe.ts'
import { Context } from './rc/vendor/cordis/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function main(): Promise<void> {
  // Case 1: publicToolName normalization, truncation, and SHA-256 suffix
  const clean = publicToolName('fs', 'read_file')
  const dirty = publicToolName('srv', 'a.b/c')
  const longName = publicToolName('server', 'x'.repeat(70))
  emit('case_1_public_tool_name', 1, 'clean_and_dirty', {
    pluginName: name,
    injectCount: inject.length,
    clean,
    dirty,
    dirtyLen: dirty.length,
  })
  emit('case_1_public_tool_name', 2, 'truncated', {
    longName,
    longLen: longName.length,
  })
  console.log('CASE_PASS|case_1_public_tool_name')

  // Case 2: resolveReconnectPolicy defaults & validation errors
  const def = resolveReconnectPolicy(undefined, 'mcp-client(demo): reconnect')
  let unknownRejected = false
  try {
    resolveReconnectPolicy({ bogus: 1 } as never, 'mcp-client(demo): reconnect')
  } catch (e) {
    unknownRejected = String(e).includes('is not a reconnect option')
  }
  let orderRejected = false
  try {
    resolveReconnectPolicy({ initialDelayMs: 100, maxDelayMs: 50 }, 'mcp-client(demo): reconnect')
  } catch (e) {
    orderRejected = String(e).includes('must be less than or equal to maxDelayMs')
  }
  let attemptsRejected = false
  try {
    resolveReconnectPolicy({ maxAttempts: 0 }, 'mcp-client(demo): reconnect')
  } catch (e) {
    attemptsRejected = String(e).includes('maxAttempts must be a positive integer')
  }
  emit('case_2_reconnect_policy', 1, 'defaults', {
    enabled: def.enabled,
    initialDelayMs: def.initialDelayMs,
    maxDelayMs: def.maxDelayMs,
    maxAttempts: def.maxAttempts,
  })
  emit('case_2_reconnect_policy', 2, 'validation', {
    unknownRejected,
    orderRejected,
    attemptsRejected,
  })
  console.log('CASE_PASS|case_2_reconnect_policy')

  // Case 3: probeServer option validation
  const ctx = new Context()
  const cfg = {
    transport: 'streamable-http' as const,
    serverName: 'demo',
    url: 'http://127.0.0.1:1/mcp',
    headers: {},
    toolCallTimeoutMs: 1000,
    closeTimeoutMs: 1000,
    expandTemplates: false,
    failOnStartupError: false,
  }
  let badTimeout = false
  try {
    await probeServer(ctx, cfg, { timeoutMs: 0 })
  } catch (e) {
    badTimeout = String(e).includes('timeoutMs must be a positive finite number')
  }
  let badPages = false
  try {
    await probeServer(ctx, cfg, { maxPages: 0 })
  } catch (e) {
    badPages = String(e).includes('maxPages must be a positive safe integer')
  }
  let badNames = false
  try {
    await probeServer(ctx, cfg, { maxToolNames: 0 })
  } catch (e) {
    badNames = String(e).includes('maxToolNames must be a positive safe integer')
  }
  emit('case_3_probe_options', 1, 'invalid_timeout_and_pages', {
    badTimeout,
    badPages,
  })
  emit('case_3_probe_options', 2, 'invalid_tool_names', {
    badNames,
  })
  console.log('CASE_PASS|case_3_probe_options')
}

await main()
console.log('ALL_SPEC_PASS|3')
