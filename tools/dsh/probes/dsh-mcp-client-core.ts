// Behavioral trace probe for PLAN-252 (`@deepseek-ai/dsh-mcp-client` Slice 1/2).
import { describeError, redactSecrets } from './rc/packages/mcp/mcp-client/src/diagnostic.ts'
import {
  assertTemplateSyntax,
  credentialRefsIn,
  resolveTemplateString,
} from './rc/packages/mcp/mcp-client/src/templates.ts'
import { McpStatusCell } from './rc/packages/mcp/mcp-client/src/status.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function main(): Promise<void> {
  // Case 1: diagnostic describeError + redactSecrets
  const inner = new RangeError('depth')
  const middle = new Error('middle', { cause: inner })
  const outer = new Error('outer', { cause: middle })
  const agg = new Error('')
  ;(agg as { code?: string }).code = 'ECONNREFUSED'
  const fetchErr = new TypeError('fetch failed', { cause: agg })

  const a = new Error('a')
  const b = new Error('b', { cause: a })
  a.cause = b

  emit('case_1_diagnostics', 1, 'describe_error', {
    nested: describeError(outer),
    syscall: describeError(fetchErr),
    cycle: describeError(a),
    undef: describeError(undefined),
    nil: describeError(null),
  })
  emit('case_1_diagnostics', 2, 'redact_secrets', {
    redacted: redactSecrets('token token-long token', ['token', 'token-long']),
    plain: redactSecrets('plain', []),
  })
  console.log('CASE_PASS|case_1_diagnostics')

  // Case 2: template refs, syntax check, and async resolution
  const refs = credentialRefsIn('Bearer ${credential:API_TOKEN}/${credential:REGION}')
  let badMsg = ''
  try {
    assertTemplateSyntax('${x${credential:A}', 'mcp-client(demo)')
  } catch (e) {
    badMsg = e instanceof Error ? e.message : String(e)
  }
  const resolved = await resolveTemplateString(
    'Bearer ${credential:API_TOKEN} (${credential:REGION})',
    'headers.Authorization',
    async (ref) => ({ API_TOKEN: 'sec-1', REGION: 'us-east' }[ref]),
  )
  let missingMsg = ''
  try {
    await resolveTemplateString('${credential:NOPE}', 'url', async () => undefined)
  } catch (e) {
    missingMsg = e instanceof Error ? e.message : String(e)
  }

  emit('case_2_templates', 1, 'refs_and_syntax', {
    refs,
    rejectedBadSyntax: badMsg.includes('is not a template token'),
  })
  emit('case_2_templates', 2, 'resolve', {
    resolved,
    missingHasName: missingMsg.includes('credential "NOPE" is not configured'),
  })
  console.log('CASE_PASS|case_2_templates')

  // Case 3: status cell transitions, observer containment, and closure tracking
  const warnings: string[] = []
  const seen: string[] = []
  const cell = new McpStatusCell((msg) => { warnings.push(msg) })
  const initialState = cell.current().state
  const initialConfirmed = cell.closure().closeConfirmed
  cell.opened()
  const openedConfirmed = cell.closure().closeConfirmed
  const dispose = cell.onChange((status) => { seen.push(status.state) })
  cell.onChange(() => { throw new Error('observer boom') })
  cell.update({ state: 'connected', toolCount: 2, connectedAt: 100 })
  dispose()
  cell.recordClosure({ closeConfirmed: true })
  cell.update({ state: 'closed', result: { closeConfirmed: true } })

  emit('case_3_status_cell', 1, 'transitions', {
    initialState,
    initialConfirmed,
    openedConfirmed,
    finalConfirmed: cell.closure().closeConfirmed,
  })
  emit('case_3_status_cell', 2, 'observers', {
    seen,
    warnCount: warnings.length,
    warnMsg: warnings[0] ?? '',
  })
  console.log('CASE_PASS|case_3_status_cell')
}

await main()
console.log('ALL_SPEC_PASS|3')
