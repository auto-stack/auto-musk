import { Context } from '@deepseek-ai/cordis'
import CredentialProvider, {
  credentialKey,
  credentialKeyId,
  credentialKeyScope,
  credentialRef,
  isCredentialKeySegment,
  isCredentialRefName,
  parseCredentialKey,
} from '@deepseek-ai/dsh-credentials'
import type { CredentialKey, CredentialRef } from '@deepseek-ai/dsh-credentials'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

async function settle(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

function errInfo(e: unknown): { name: string; msg: string } {
  return {
    name: e instanceof Error ? e.name : 'non-error',
    msg: e instanceof Error ? e.message : String(e),
  }
}

class TestCredProvider extends CredentialProvider {
  async resolve() { return undefined }
  async describe() { return { configured: false, writable: true } }
  async set() {}
  async unset() {}
  async readRecord() { return undefined }
  async describeRecord() { return { configured: false, writable: true } }
  async listRecords() { return [] }
  async modifyRecord() { return undefined }
  async deleteRecord() {}
  emitRef(ref: CredentialRef) { this.notifyUpdated(ref) }
  emitKey(key: CredentialKey) { this.notifyRecordUpdated(key) }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_ref_grammar'
  const r1 = credentialRef('DEEPSEEK_API_KEY')
  const r2 = credentialRef('_PRIVATE_9')
  trace(c, 1, 'accepts_valid_posix_refs', {
    r1,
    r2,
    okUpper: isCredentialRefName('ABC_123'),
    okLower: isCredentialRefName('abc_def'),
    okUnderscore: isCredentialRefName('_'),
  })

  let badDigit = { name: '', msg: '' }
  try {
    credentialRef('9BAD')
  } catch (e) {
    badDigit = errInfo(e)
  }
  let badDash = { name: '', msg: '' }
  try {
    credentialRef('A-B')
  } catch (e) {
    badDash = errInfo(e)
  }
  trace(c, 2, 'rejects_invalid_refs', {
    emptyOk: isCredentialRefName(''),
    slashOk: isCredentialRefName('a/b'),
    digitName: badDigit.name,
    digitMsg: badDigit.msg,
    dashName: badDash.name,
    dashMsg: badDash.msg,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_key_grammar_and_parts'
  const k = credentialKey('llm-pi-ai', 'openai-1')
  const p = parseCredentialKey('mcp-oauth/github-app')
  trace(c, 1, 'valid_keys_and_segments', {
    key: k,
    scope: credentialKeyScope(k),
    id: credentialKeyId(k),
    parsed: p,
    parsedScope: credentialKeyScope(p),
    parsedId: credentialKeyId(p),
    segValid: isCredentialKeySegment('a-1'),
    segUpper: isCredentialKeySegment('Abc'),
    segDigit: isCredentialKeySegment('1a'),
    segSlash: isCredentialKeySegment('a/b'),
  })

  let badNoSlash = { name: '', msg: '' }
  try {
    parseCredentialKey('noslash')
  } catch (e) {
    badNoSlash = errInfo(e)
  }
  let badTwoSlash = { name: '', msg: '' }
  try {
    parseCredentialKey('a/b/c')
  } catch (e) {
    badTwoSlash = errInfo(e)
  }
  let badSeg = { name: '', msg: '' }
  try {
    credentialKey('Bad_Scope', 'ok')
  } catch (e) {
    badSeg = errInfo(e)
  }
  trace(c, 2, 'rejects_invalid_keys', {
    noSlashName: badNoSlash.name,
    noSlashMsg: badNoSlash.msg,
    twoSlashName: badTwoSlash.name,
    twoSlashMsg: badTwoSlash.msg,
    badSegName: badSeg.name,
    badSegMsg: badSeg.msg,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_notify_contained_fan_out'
  const ctx = new Context()
  const warns: unknown[][] = []
  ctx.logger.warn = (...args: unknown[]) => {
    warns.push(args)
  }
  await ctx.plugin(TestCredProvider)
  const seen: string[] = []
  ctx.on('credentials/reference-updated', (ref) => {
    seen.push(`sync-throw:${ref}`)
    throw new Error('boom-sync')
  })
  ctx.on('credentials/reference-updated', (ref) => {
    seen.push(`ok:${ref}`)
  })
  const ref = credentialRef('API_KEY')
  ;(ctx.credentials as TestCredProvider).emitRef(ref)
  await settle()

  trace(c, 1, 'sync_listener_failure_contained', {
    seen,
    warnCount: warns.length,
    firstWarnFmt: String(warns[0]?.[0] ?? ''),
    firstWarnEv: String(warns[0]?.[1] ?? ''),
    firstWarnSub: String(warns[0]?.[2] ?? ''),
  })

  const warnsBefore = warns.length
  const seenAsync: string[] = []
  ctx.on('credentials/reference-updated', async (r) => {
    seenAsync.push(`async-reject:${r}`)
    throw new Error('boom-async')
  })
  ;(ctx.credentials as TestCredProvider).emitRef(credentialRef('TOK_2'))
  await settle()
  trace(c, 2, 'async_listener_rejection_contained', {
    seenAsync,
    newWarns: warns.length - warnsBefore,
    lastWarnSub: String(warns[warns.length - 2]?.[2] ?? ''),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_record_notify_and_disposal'
  const ctx = new Context()
  const fiber = await ctx.plugin(TestCredProvider)
  const recSeen: string[] = []
  const refSeen: string[] = []
  ctx.on('credentials/record-updated', (k) => { recSeen.push(k) })
  ctx.on('credentials/reference-updated', (r) => { refSeen.push(r) })
  const key = credentialKey('oauth-a', 'route-1')
  ;(ctx.credentials as TestCredProvider).emitKey(key)
  await settle()

  trace(c, 1, 'record_event_isolated_from_ref', {
    recSeen,
    refSeenCount: refSeen.length,
    mountedBefore: ctx.credentials !== undefined,
  })

  await fiber.dispose()
  await settle()
  trace(c, 2, 'service_removed_with_fiber', {
    mountedAfter: ctx.credentials !== undefined,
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
