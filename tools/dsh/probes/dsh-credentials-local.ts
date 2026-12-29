import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { Context } from './rc/vendor/cordis/src/index.ts'
import { createLaunchEnvironmentSnapshot, DSH_LAUNCH_ENVIRONMENT_KEY } from './rc/packages/util/launch-environment/src/index.ts'
import { credentialRef, parseCredentialKey } from './rc/packages/credentials/credentials/src/index.ts'
import LocalCredentialProvider, {
  CREDENTIALS_FILENAME,
  DOCUMENT_VERSION,
  parseCredentialsDocument,
  renderFlatLayoutMigration,
  resolveSpec,
} from './rc/packages/credentials/credentials-local/src/index.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

function catchMsg(fn: () => unknown, mask = ''): string {
  try {
    fn()
    return 'NO_ERR'
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e)
    return mask ? m.replaceAll(mask, '<DOC>') : m
  }
}

async function catchAsyncMsg(fn: () => Promise<unknown>, mask = ''): Promise<string> {
  try {
    await fn()
    return 'NO_ERR'
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e)
    return mask ? m.replaceAll(mask, '<DOC>') : m
  }
}

function mapToObj<V>(m: Map<string, V>): Record<string, V> {
  const out: Record<string, V> = {}
  for (const [k, v] of m.entries()) out[k] = v
  return out
}

function errCodeOnly(msg: string): string {
  const idx = msg.indexOf(': ')
  if (idx < 0) return msg
  return msg.slice(0, msg.indexOf(' at line'))
}

async function case1(): Promise<void> {
  const cid = 'case_1_spec_parse_and_migration'
  const defSpec = resolveSpec({ dshHome: join(tmpdir(), 'dsh-probe-home') })
  const ovSpec = resolveSpec({ path: join(tmpdir(), 'custom.yaml'), watch: false, debounceMs: 25 })
  const emptyDoc = parseCredentialsDocument('', '<DOC>')
  const commentDoc = parseCredentialsDocument('# just a comment\n\n', '<DOC>')
  const validText = [
    'version: 1',
    'refs:',
    '  DEEPSEEK_API_KEY: "sk-abc"',
    'records:',
    '  my-plugin/acct:',
    '    kind: api-key',
    '    key: sk-rec',
    '    env:',
    '      EXTRA_TOKEN: tok-1',
    'foreignKey: keep-me',
    '',
  ].join('\n')
  const validDoc = parseCredentialsDocument(validText, '<DOC>')
  const markerDoc = parseCredentialsDocument('%YAML 1.2\n---\nversion: 1\nrefs:\n  M_KEY: "m-val"\n...\n', '<DOC>')
  const emojiSecret = 'sk-😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀'
  const emojiDoc = parseCredentialsDocument(`version: 1\nrefs:\n  EMOJI_KEY: "${emojiSecret}"\n`, '<DOC>')
  emit(cid, 1, 'spec_and_valid_parse', {
    filename: CREDENTIALS_FILENAME,
    docVersion: DOCUMENT_VERSION,
    defBase: basename(defSpec.filename),
    defWatch: defSpec.watch,
    defDebounce: defSpec.debounceMs,
    ovBase: basename(ovSpec.filename),
    ovWatch: ovSpec.watch,
    ovDebounce: ovSpec.debounceMs,
    emptyRefs: mapToObj(emptyDoc.refs),
    emptyRecs: mapToObj(emptyDoc.records),
    emptyIgnored: emptyDoc.ignoredKeys,
    commentRefsLen: commentDoc.refs.size,
    validRefs: mapToObj(validDoc.refs),
    validRecs: mapToObj(validDoc.records),
    validIgnored: validDoc.ignoredKeys,
    markerRefs: mapToObj(markerDoc.refs),
    emojiRefs: mapToObj(emojiDoc.refs),
  })

  const secret = 'sk-ultra-secret-xyz'
  const badYamlMsg = catchMsg(() => parseCredentialsDocument(`version: 1\nrefs:\n  A: "${secret}\n`, '<DOC>'))
  const flatErr = catchMsg(() => parseCredentialsDocument('FOO: bar\n', '<DOC>'))
  const verErr = catchMsg(() => parseCredentialsDocument('version: 2\nrefs: {}\n', '<DOC>'))
  const nonMapErr = catchMsg(() => parseCredentialsDocument('- a\n- b\n', '<DOC>'))
  const emptyRefErr = catchMsg(() => parseCredentialsDocument('version: 1\nrefs:\n  FOO: ""\n', '<DOC>'))
  const flatText = '# keep header\nFOO: bar\nBAZ: "qux"'
  const migOk = renderFlatLayoutMigration(flatText)
  const migVer = renderFlatLayoutMigration('version: 1\nrefs:\n  A: b\n')
  const migEmptyFlow = renderFlatLayoutMigration('{}')
  const migDirective = renderFlatLayoutMigration('---\nFOO: bar\n')
  const migBadKey = renderFlatLayoutMigration('bad-key: bar\n')
  const migEmptyVal = renderFlatLayoutMigration('FOO: ""\n')
  emit(cid, 2, 'parse_errors_and_migration', {
    badYamlHasSecret: badYamlMsg.includes(secret),
    badYamlPrefix: errCodeOnly(badYamlMsg),
    flatErr,
    verErr,
    nonMapErr,
    emptyRefErr,
    migOk,
    migVerUndef: migVer === undefined,
    migEmptyFlowUndef: migEmptyFlow === undefined,
    migDirectiveUndef: migDirective === undefined,
    migBadKeyUndef: migBadKey === undefined,
    migEmptyValUndef: migEmptyVal === undefined,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_precedence_masking_and_refs'
  const dir = await mkdtemp(join(tmpdir(), 'dsh-cl-c2-'))
  try {
    const file = join(dir, '.credentials.yaml')
    await writeFile(file, [
      '# top comment',
      'version: 1',
      'refs:',
      '  # first annotation',
      '  FILE_KEY: "sk-1234567890abcdefghijklmnop"',
      '  SHORT_KEY: "tiny"',
      '',
    ].join('\n'), 'utf8')
    const ctx = new Context()
    ctx.provide(DSH_LAUNCH_ENVIRONMENT_KEY, createLaunchEnvironmentSnapshot([
      {
        source: 'process',
        values: {
          FILE_KEY: 'from-process',
          PROC_KEY: 'p-val',
          EMPTY_PROC: '',
        },
      },
      {
        source: 'project-env',
        values: {
          PROC_KEY: 'proj-shadowed',
          PROJ_KEY: 'proj-val',
          EMPTY_PROC: 'from-proj',
        },
      },
      {
        source: 'user-env',
        values: {
          PROJ_KEY: 'user-shadowed',
          USER_KEY: 'user-val',
        },
      },
    ]))
    const events: string[] = []
    ctx.on('credentials/reference-updated', (ref) => { events.push(ref) })
    const stop = await ctx.plugin(LocalCredentialProvider, { path: file, watch: false })
    const prov = ctx.credentials
    const rFile = await prov.resolve(credentialRef('FILE_KEY'))
    const rProc = await prov.resolve(credentialRef('PROC_KEY'))
    const rEmpty = await prov.resolve(credentialRef('EMPTY_PROC'))
    const rProj = await prov.resolve(credentialRef('PROJ_KEY'))
    const rUser = await prov.resolve(credentialRef('USER_KEY'))
    const rMiss = await prov.resolve(credentialRef('MISSING_KEY'))
    const dFile = await prov.describe(credentialRef('FILE_KEY'))
    const dShort = await prov.describe(credentialRef('SHORT_KEY'))
    const dProc = await prov.describe(credentialRef('PROC_KEY'))
    const dMiss = await prov.describe(credentialRef('MISSING_KEY'))
    emit(cid, 1, 'precedence_and_masking', {
      rFile,
      rProc,
      rEmpty,
      rProj,
      rUser,
      rMissUndef: rMiss === undefined,
      dFile,
      dShort,
      dProc,
      dMiss,
    })

    const emptySetErr = await catchAsyncMsg(() => prov.set(credentialRef('SHORT_KEY'), ''))
    await prov.set(credentialRef('ADDED_KEY'), 'val: with # chars')
    const afterAdd = await prov.resolve(credentialRef('ADDED_KEY'))
    await prov.unset(credentialRef('FILE_KEY'))
    const afterUnsetText = await readFile(file, 'utf8')
    const eventsBeforeAbsent = events.length
    await prov.unset(credentialRef('NEVER_SET'))
    await prov.unset(credentialRef('toString'))
    const eventsAfterAbsent = events.length
    const rToStringUndef = (await prov.resolve(credentialRef('toString'))) === undefined
    const dToString = await prov.describe(credentialRef('toString'))
    const hasFirstAnnot = afterUnsetText.includes('# first annotation')
    const hasTopComment = afterUnsetText.includes('# top comment')
    const hasShort = (await prov.resolve(credentialRef('SHORT_KEY')))?.value === 'tiny'
    const fileRevealsProc = await prov.resolve(credentialRef('FILE_KEY'))
    await stop.dispose()

    // Non-first multi-line entry followed by blank line + emoji secret round-trip + inline non-empty flow map
    const mlFile = join(dir, 'ml.credentials.yaml')
    await writeFile(mlFile, 'version: 1\nrefs:\n  FIRST: a\n  SECOND: |-\n    line1\n    line2\n\n  THIRD: c\n', 'utf8')
    const ctxMl = new Context()
    const stopMl = await ctxMl.plugin(LocalCredentialProvider, { path: mlFile, watch: false })
    await ctxMl.credentials.unset(credentialRef('SECOND'))
    const mlAfterSecond = await ctxMl.credentials.resolve(credentialRef('SECOND'))
    const mlThird = await ctxMl.credentials.resolve(credentialRef('THIRD'))
    const emojiKey = 'sk-😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀'
    await ctxMl.credentials.set(credentialRef('EMOJI_KEY'), emojiKey)
    const dEmoji = await ctxMl.credentials.describe(credentialRef('EMOJI_KEY'))
    await stopMl.dispose()

    const flowFile = join(dir, 'flow.credentials.yaml')
    await writeFile(flowFile, 'version: 1\nrefs: { FOO: bar }\n', 'utf8')
    const ctxFlow = new Context()
    const stopFlow = await ctxFlow.plugin(LocalCredentialProvider, { path: flowFile, watch: false })
    await ctxFlow.credentials.set(credentialRef('BAR'), 'baz')
    await ctxFlow.credentials.unset(credentialRef('FOO'))
    const flowFoo = await ctxFlow.credentials.resolve(credentialRef('FOO'))
    const flowBar = await ctxFlow.credentials.resolve(credentialRef('BAR'))
    await stopFlow.dispose()
    const flowDisk = parseCredentialsDocument(await readFile(flowFile, 'utf8'), '<DOC>')

    emit(cid, 2, 'writes_comments_and_unset', {
      emptySetErr,
      afterAdd,
      hasFirstAnnot,
      hasTopComment,
      hasShort,
      fileRevealsProc,
      events,
      absentSilent: eventsBeforeAbsent === eventsAfterAbsent,
      rToStringUndef,
      dToString,
      mlSecondUndef: mlAfterSecond === undefined,
      mlThird,
      dEmoji,
      flowFooUndef: flowFoo === undefined,
      flowBar,
      flowDiskRefs: mapToObj(flowDisk.refs),
    })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_records_validation_and_persistence'
  const dir = await mkdtemp(join(tmpdir(), 'dsh-cl-c3-'))
  try {
    const file = join(dir, '.credentials.yaml')
    const ctx = new Context()
    const recEvents: string[] = []
    ctx.on('credentials/record-updated', (k) => { recEvents.push(k) })
    const fiber = await ctx.plugin(LocalCredentialProvider, { path: file, watch: false })
    const prov = ctx.credentials

    const kEmpty = parseCredentialKey('owner-a/empty')
    const kGrant = parseCredentialKey('owner-a/oauth')
    const kOther = parseCredentialKey('owner-b/oauth')
    await prov.set(credentialRef('COEXIST_REF'), 'ref-val')
    await prov.modifyRecord(kEmpty, async () => ({ kind: 'api-key' }))
    await prov.modifyRecord(kGrant, async () => ({ kind: 'grant', payload: { token: 't1', exp: 42, ok: true } }))
    await prov.modifyRecord(kOther, async () => ({ kind: 'grant', payload: { token: 't2' } }))
    const dEmpty = await prov.describeRecord(kEmpty)
    const dMiss = await prov.describeRecord(parseCredentialKey('owner-a/missing'))
    const rGrant = await prov.readRecord(kGrant)
    const rOther = await prov.readRecord(kOther)
    const listed = await prov.listRecords()
    const refStill = await prov.resolve(credentialRef('COEXIST_REF'))
    emit(cid, 1, 'records_roundtrip', {
      dEmpty,
      dMiss,
      rGrant,
      rOther,
      listed,
      refStill,
    })

    const countBeforeNoop = recEvents.length
    const noopRes = await prov.modifyRecord(kGrant, async (cur) => {
      void cur
      return undefined
    })
    const countAfterNoop = recEvents.length
    const infErr = await catchAsyncMsg(() =>
      prov.modifyRecord(kGrant, async () => ({ kind: 'grant', payload: { n: Number.POSITIVE_INFINITY } })))
    const cyc: Record<string, unknown> = {}
    cyc['self'] = cyc
    const cycErr = await catchAsyncMsg(() =>
      prov.modifyRecord(kGrant, async () => ({ kind: 'grant', payload: cyc })))
    const emptyKeyErr = await catchAsyncMsg(() =>
      prov.modifyRecord(kEmpty, async () => ({ kind: 'api-key', key: '' })))
    await prov.deleteRecord(kOther)
    const countBeforeAbsentDel = recEvents.length
    await prov.deleteRecord(parseCredentialKey('owner-a/never'))
    const countAfterAbsentDel = recEvents.length
    await fiber.dispose()
    emit(cid, 2, 'records_modify_delete_and_guards', {
      noopSilent: countBeforeNoop === countAfterNoop,
      noopReturnedSame: (noopRes as { payload?: { token?: string } } | undefined)?.payload?.token === 't1',
      infErr,
      cycErr,
      emptyKeyErr,
      absentDelSilent: countBeforeAbsentDel === countAfterAbsentDel,
      recEvents,
    })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_reload_migration_and_disposal'
  const dir = await mkdtemp(join(tmpdir(), 'dsh-cl-c4-'))
  try {
    const file = join(dir, '.credentials.yaml')
    await writeFile(file, '# legacy flat\nLEGACY_KEY: legacy-val\n', 'utf8')
    const ctx1 = new Context()
    const fiber1 = await ctx1.plugin(LocalCredentialProvider, { path: file, watch: false })
    const migText = await readFile(file, 'utf8')
    const legacyRes = await ctx1.credentials.resolve(credentialRef('LEGACY_KEY'))
    await fiber1.dispose()

    const warns: string[] = []
    const ctx2 = new Context()
    ;(ctx2 as unknown as { logger: { warn: (...a: unknown[]) => void; info: (...a: unknown[]) => void } }).logger = {
      warn: (fmt: unknown, ...rest: unknown[]) => {
        const s = String(fmt).replaceAll(file, '<DOC>')
        warns.push(rest.length > 0 ? `${s}|${rest.map(x => String(x).replaceAll(file, '<DOC>')).join('|')}` : s)
      },
      info: () => {},
    }
    const secretForeign = 'do-not-print-me'
    await writeFile(file, `version: 1\nforeignKey: "${secretForeign}"\nrefs:\n  LIVE_KEY: v1\n`, 'utf8')
    const fiber2 = await ctx2.plugin(LocalCredentialProvider, { path: file, watch: false })
    const warnHasKey = warns.some(w => w.includes('foreignKey'))
    const warnHasSecret = warns.some(w => w.includes(secretForeign))
    emit(cid, 1, 'boot_migration_and_ignored', {
      migStartsWithV1: migText.startsWith('version: 1\nrefs:\n'),
      migPreservesComment: migText.includes('  # legacy flat'),
      legacyRes,
      warnHasKey,
      warnHasSecret,
    })

    const prov = ctx2.credentials
    await fiber2.dispose()
    const setDisp = await catchAsyncMsg(() => prov.set(credentialRef('A_KEY'), 'x'))
    const unsetDisp = await catchAsyncMsg(() => prov.unset(credentialRef('A_KEY')))
    const modDisp = await catchAsyncMsg(() => prov.modifyRecord(parseCredentialKey('p/id'), async () => undefined))
    const delDisp = await catchAsyncMsg(() => prov.deleteRecord(parseCredentialKey('p/id')))
    emit(cid, 2, 'disposal', {
      setDisp,
      unsetDisp,
      modDisp,
      delDisp,
    })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
