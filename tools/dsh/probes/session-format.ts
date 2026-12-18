import assert from 'node:assert/strict'
import {
  createSessionFormatCatalog,
  createSessionFormatChain,
  defineSessionFormatMigration,
  inspectSessionFormatVersion,
  isSessionFormatJsonObject,
  parseSessionFormatLogFilename,
  SessionFormatError,
  SessionFormatEventCollector,
  sessionFormatCount,
  sessionFormatLogFilename,
  sessionFormatSafeInteger,
  SessionFormatUnsupportedMigrationError,
  sessionFormatVersion,
  snapshotSessionFormatHeader,
  snapshotSessionFormatJson,
  type SessionFormatArtifact,
  type SessionFormatCodec,
  type SessionFormatEvent,
  type SessionFormatHeader,
  type SessionFormatMigration,
  type SessionFormatMigrationContext,
} from '@deepseek-ai/dsh-session-format'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function expectThrows(fn: () => unknown): unknown {
  try {
    fn()
  } catch (err) {
    return err
  }
  assert.fail('expected call to throw')
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function makeHeader(version: number, id = 's-1', extra: Record<string, unknown> = {}): SessionFormatHeader {
  return {
    version,
    id,
    createdAt: 100,
    isSeeded: false,
    delegationDepth: 0,
    ...extra,
  }
}

function case1(): void {
  const c = 'case_1_v01_json_guards_snapshots_and_filenames'

  const negZeroErr = expectThrows(() => sessionFormatCount(-0, 'c'))
  const nonObjErr = expectThrows(() => inspectSessionFormatVersion([]))
  const safeNeg = sessionFormatSafeInteger(-42, 'i')
  const maxVer = sessionFormatVersion(Number.MAX_SAFE_INTEGER, 'v')
  const inspectVer = inspectSessionFormatVersion({ version: 4 })

  const protoObj = JSON.parse('{"__proto__":{"safe":true},"arr":[1,2]}') as Record<string, unknown>
  const snapJson = snapshotSessionFormatJson(protoObj, 'payload') as Record<string, unknown>
  const snapHdr = snapshotSessionFormatHeader(makeHeader(4, 's1'))

  trace(c, 1, 'json_guards_and_snapshots', {
    obj_true: isSessionFormatJsonObject({ a: 1 }) === true,
    null_false: isSessionFormatJsonObject(null) === false,
    arr_false: isSessionFormatJsonObject([]) === false,
    count_zero_ok: sessionFormatCount(0, 'c') === 0,
    neg_zero_threw: errMsg(negZeroErr).includes('non-negative safe integer'),
    safe_neg_int: safeNeg,
    max_safe_ver: maxVer,
    inspect_ver: inspectVer,
    non_obj_threw: errMsg(nonObjErr) === 'Session header must be a JSON object',
    snap_frozen: Object.isFrozen(snapJson) && Object.isFrozen(snapJson.arr as object),
    hdr_id: snapHdr.id,
    hdr_frozen: Object.isFrozen(snapHdr),
  })

  trace(c, 2, 'log_filenames', {
    f0: sessionFormatLogFilename(0),
    f4: sessionFormatLogFilename(4),
    fmax: sessionFormatLogFilename(Number.MAX_SAFE_INTEGER),
    p0: parseSessionFormatLogFilename('session.jsonl'),
    p12: parseSessionFormatLogFilename('session.v12.jsonl'),
    pmax_ok: parseSessionFormatLogFilename('session.v9007199254740991.jsonl') === Number.MAX_SAFE_INTEGER,
    pv0_undef: parseSessionFormatLogFilename('session.v0.jsonl') === undefined,
    pv01_undef: parseSessionFormatLogFilename('session.v01.jsonl') === undefined,
    pover_undef: parseSessionFormatLogFilename('session.v9007199254740992.jsonl') === undefined,
    pgz_undef: parseSessionFormatLogFilename('session.jsonl.gz') === undefined,
  })
  casePass(c)
}

function case2(): void {
  const c = 'case_2_v02_event_collector_and_migration_declarations'

  const collector = new SessionFormatEventCollector()
  collector.emitEvent({ type: 'start', seq: 0, time: 10, data: null })
  const iterRun = {
    runType: 'compact',
    firstSeq: 1,
    eventCount: 2,
    expand(): Iterable<SessionFormatEvent> {
      const items: SessionFormatEvent[] = [
        { type: 'msg', seq: 1, time: 20, data: 'a' },
        { type: 'msg', seq: 2, time: 30, data: 'b' },
      ]
      return {
        [Symbol.iterator]() {
          let idx = 0
          return {
            next() {
              if (idx < items.length) {
                return { done: false, value: items[idx++]! }
              }
              return { done: true, value: undefined as never }
            },
          }
        },
      }
    },
  }
  collector.emitRun(iterRun)

  trace(c, 1, 'event_collector', {
    count: collector.values.length,
    seq0: collector.values[0]!.seq,
    seq1: collector.values[1]!.seq,
    seq2: collector.values[2]!.seq,
    data2: String(collector.values[2]!.data),
  })

  const baseMigration = (name: string, fromVersion: number, toVersion: number): SessionFormatMigration => ({
    name,
    fromVersion,
    toVersion,
    migrateHeader: h => ({ ...h, version: toVersion }),
    validateTargetHeader: () => {},
    createStage: () => ({
      transformEvent: (ev, out) => { out.emitEvent(ev) },
      transformRun: (run, out) => { out.emitRun(run) },
      finish: () => 0,
    }),
  })

  const defFrozen = Object.isFrozen(defineSessionFormatMigration(baseMigration('m0->1', 0, 1)))
  const nonAdjErr = expectThrows(() => defineSessionFormatMigration(baseMigration('bad', 0, 2)))
  const dupFromErr = expectThrows(() => createSessionFormatChain({
    currentVersion: 1,
    migrations: [baseMigration('a', 0, 1), baseMigration('b', 0, 1)],
    restoreCurrentHeader: h => h,
  }))
  const dupNameErr = expectThrows(() => createSessionFormatChain({
    currentVersion: 2,
    migrations: [baseMigration('same', 0, 1), baseMigration('same', 1, 2)],
    restoreCurrentHeader: h => h,
  }))
  const missingErr = expectThrows(() => createSessionFormatChain({
    currentVersion: 2,
    migrations: [baseMigration('m0', 0, 1)],
    restoreCurrentHeader: h => h,
  }))
  const futureErr = expectThrows(() => createSessionFormatChain({
    currentVersion: 1,
    migrations: [baseMigration('m0', 0, 1), baseMigration('m1', 1, 2)],
    restoreCurrentHeader: h => h,
  }))

  trace(c, 2, 'define_and_chain_validation', {
    def_frozen: defFrozen,
    non_adj_threw: errMsg(nonAdjErr).includes('must declare adjacent v0->v1'),
    dup_from_threw: errMsg(dupFromErr).includes('is duplicated'),
    dup_name_threw: errMsg(dupNameErr).includes('Session migration name "same" is duplicated'),
    missing_is_unsupp: missingErr instanceof SessionFormatUnsupportedMigrationError,
    future_threw: errMsg(futureErr).includes('does not lead to current v1'),
  })
  casePass(c)
}

function case3(): void {
  const c = 'case_3_v03_chain_streaming_multi_stage_and_refusals'

  let stage0Kind = ''
  let stage1Kind = ''
  const m01: SessionFormatMigration = {
    name: 'v0->v1',
    fromVersion: 0,
    toVersion: 1,
    migrateHeader: h => ({ ...h, version: 1, agentPreset: 'm1' }),
    validateTargetHeader: () => {},
    createStage(input) {
      stage0Kind = input.sourceKind
      return {
        transformEvent(ev, out) {
          out.emitEvent({ ...ev, type: `v1:${ev.type}` })
        },
        transformRun(run, out) {
          out.emitRun(run)
        },
        finish: () => 2,
      }
    },
  }
  const m12: SessionFormatMigration = {
    name: 'v1->v2',
    fromVersion: 1,
    toVersion: 2,
    migrateHeader: h => ({ ...h, version: 2 }),
    validateTargetHeader: () => {},
    createStage(input) {
      stage1Kind = input.sourceKind
      return {
        transformEvent(ev, out) {
          out.emitEvent({ ...ev, type: `v2:${ev.type}` })
        },
        transformRun(run, out) {
          for (const ev of run.expand()) out.emitEvent({ ...ev, type: `run2:${ev.type}` })
        },
        finish(out) {
          out.emitEvent({ type: 'tail', seq: 9, time: 90, data: 'end' })
          return 3
        },
      }
    },
  }

  const chain = createSessionFormatChain({
    currentVersion: 2,
    migrations: [m12, m01],
    restoreCurrentHeader: h => ({ ...h, cwd: '/restored' }),
  })
  const migHdr = chain.migrateHeader(makeHeader(0, 's-0'))
  const collector = new SessionFormatEventCollector()
  const stream = chain.createStream(makeHeader(0, 's-0'), undefined, collector)
  stream.emitEvent({ type: 'init', seq: 0, time: 1, data: 1 })
  stream.emitRun({
    runType: 'r',
    firstSeq: 1,
    eventCount: 1,
    expand: () => [{ type: 'step', seq: 1, time: 2, data: 2 }],
  })
  const finalCut = stream.finish()

  trace(c, 1, 'chain_multi_stage_stream', {
    stage0_kind: stage0Kind,
    stage1_kind: stage1Kind,
    stream_header_ver: stream.header.version,
    migrated_hdr_ver: migHdr.version,
    migrated_hdr_cwd: migHdr.cwd ?? '',
    emitted_count: collector.values.length,
    final_cut: finalCut,
    last_type: collector.values[collector.values.length - 1]!.type,
  })

  const badStageChain = createSessionFormatChain({
    currentVersion: 1,
    migrations: [{
      name: 'refuse01',
      fromVersion: 0,
      toVersion: 1,
      migrateHeader: h => ({ ...h, version: 1 }),
      validateTargetHeader: () => {},
      createStage: () => ({
        transformEvent(ev) {
          if (ev.type === 'wrap') throw new Error('bad row')
          if (ev.type === 'explicit') throw new SessionFormatUnsupportedMigrationError('explicit stop')
        },
        transformRun: () => {},
        finish: () => 0,
      }),
    }],
    restoreCurrentHeader: h => h,
  })
  const badStream = badStageChain.createStream(makeHeader(0), 0, new SessionFormatEventCollector())
  const wrappedErr = expectThrows(() => badStream.emitEvent({ type: 'wrap', seq: 0, time: 0, data: null }))
  const explicitErr = expectThrows(() => badStream.emitEvent({ type: 'explicit', seq: 0, time: 0, data: null }))

  const cutChain = createSessionFormatChain({
    currentVersion: 1,
    migrations: [{
      name: 'cutMismatch',
      fromVersion: 0,
      toVersion: 1,
      migrateHeader: h => ({ ...h, version: 1 }),
      validateTargetHeader: () => {},
      createStage: () => ({
        headerInheritedEventCount: 1,
        transformEvent: () => {},
        transformRun: () => {},
        finish: () => 2,
      }),
    }],
    restoreCurrentHeader: h => h,
  })
  const cutStream = cutChain.createStream(makeHeader(0), 1, new SessionFormatEventCollector())
  const cutErr = expectThrows(() => cutStream.finish())

  trace(c, 2, 'chain_refusal_and_cut_mismatch', {
    wrapped_is_unsupp: wrappedErr instanceof SessionFormatUnsupportedMigrationError,
    wrapped_has_prefix: errMsg(wrappedErr).includes('refuse01 refuses this format v0 Session: bad row'),
    wrapped_has_cause: wrappedErr instanceof Error && wrappedErr.cause instanceof Error,
    explicit_preserved: errMsg(explicitErr) === 'explicit stop',
    cut_mismatch_is_err: cutErr instanceof SessionFormatError && errMsg(cutErr).includes('changed its predeclared inherited cut'),
  })
  casePass(c)
}

function case4(): void {
  const c = 'case_4_v04_catalog_header_restore_and_encode'

  const makeCodec = (ver: number): SessionFormatCodec => ({
    version: ver,
    decodeHeader: raw => raw as SessionFormatHeader,
    createDecoder: (raw, _recovery) => ({
      header: snapshotSessionFormatHeader(raw as SessionFormatHeader),
      headerInheritedEventCount: ver === 2 ? undefined : 1,
      decodeRow(row, ctx: SessionFormatMigrationContext) {
        ctx.emitEvent(row as SessionFormatEvent)
      },
      finish: () => 1,
    }),
  })

  const migrations: SessionFormatMigration[] = [
    {
      name: 'cat0->1',
      fromVersion: 0,
      toVersion: 1,
      migrateHeader(h) {
        if (h.id === 'refuse') throw new Error('blocked header')
        return { ...h, version: 1 }
      },
      validateTargetHeader: () => {},
      createStage: () => ({
        headerInheritedEventCount: 1,
        transformEvent: (ev, out) => { out.emitEvent({ ...ev, type: `m1:${ev.type}` }) },
        transformRun: (run, out) => { out.emitRun(run) },
        finish: () => 1,
      }),
    },
    {
      name: 'cat1->2',
      fromVersion: 1,
      toVersion: 2,
      migrateHeader: h => ({ ...h, version: 2 }),
      validateTargetHeader: () => {},
      createStage: () => ({
        headerInheritedEventCount: 1,
        transformEvent: (ev, out) => { out.emitEvent(ev) },
        transformRun: (run, out) => { out.emitRun(run) },
        finish: () => 1,
      }),
    },
  ]

  let curRestoreCalls = 0
  let transRestoreCalls = 0
  let failTrans = false
  const encoder = {
    tag: 'enc-ok',
    encodeHeader(header: SessionFormatHeader, inheritedEventCount: number) {
      return { ...header, inheritedEventCount }
    },
    encodeEvent(event: SessionFormatEvent) {
      return { ...event, encodedBy: this.tag }
    },
  }

  const catalog = createSessionFormatCatalog({
    currentVersion: 2,
    codecs: [makeCodec(0), makeCodec(1), makeCodec(2)],
    migrations,
    restoreCurrentHeader: h => h,
    currentEncoder: encoder,
    restoreCurrent(art) {
      curRestoreCalls += 1
      if (failTrans) throw new Error('current check failed')
      return art
    },
    restoreTransformedCurrent(art) {
      transRestoreCalls += 1
      if (failTrans) throw new Error('transformed check failed')
      return art
    },
  })

  const rCur = catalog.readHeader(makeHeader(2))
  const rMig = catalog.readHeader(makeHeader(0))
  const rFut = catalog.readHeader(makeHeader(3))
  const rBad = catalog.readHeader('not-object')
  const rRef = catalog.readHeader(makeHeader(0, 'refuse'))

  const encH = catalog.encodeCurrentHeader(makeHeader(2), 1)
  const encEv = catalog.encodeCurrentEvent({ type: 'ev', seq: 0, time: 1, data: 'x' })
  const wrongEncErr = expectThrows(() => catalog.encodeCurrentHeader(makeHeader(1), 1))

  trace(c, 1, 'catalog_readHeader_and_encode', {
    rh_cur_status: rCur.status,
    rh_mig_status: rMig.status,
    rh_future_status: rFut.status,
    rh_bad_status: rBad.status,
    rh_refused_status: rRef.status,
    enc_hdr_ver: encH.version,
    enc_event_bound: String(encEv.encodedBy),
    enc_wrong_threw: errMsg(wrongEncErr).includes('encodeCurrent requires Session format v2'),
  })

  const rcTrans = catalog.createRestore(makeHeader(2), { recovery: 'strict', validation: 'transformed' })
  rcTrans.decodeRow({ type: 'e', seq: 0, time: 1, data: 'ok' })
  rcTrans.finish()
  const afterCurTrans = curRestoreCalls

  const rcCur = catalog.createRestore(makeHeader(2), { recovery: 'strict', validation: 'current' })
  rcCur.decodeRow({ type: 'e', seq: 0, time: 1, data: 'ok' })
  rcCur.finish()
  const afterCurStrict = curRestoreCalls

  const rmTrans = catalog.createRestore(makeHeader(0), { recovery: 'strict', validation: 'transformed' })
  rmTrans.decodeRow({ type: 'row', seq: 0, time: 1, data: 'd' })
  const migArtifact: SessionFormatArtifact = rmTrans.finish()

  failTrans = true
  const rmFailTrans = catalog.createRestore(makeHeader(0), { recovery: 'strict', validation: 'transformed' })
  rmFailTrans.decodeRow({ type: 'row', seq: 0, time: 1, data: 'd' })
  const transErr = expectThrows(() => rmFailTrans.finish())

  const rmFailCur = catalog.createRestore(makeHeader(0), { recovery: 'strict', validation: 'current' })
  rmFailCur.decodeRow({ type: 'row', seq: 0, time: 1, data: 'd' })
  const curErr = expectThrows(() => rmFailCur.finish())

  trace(c, 2, 'catalog_restore_current_and_migrated', {
    cur_trans_calls: afterCurTrans,
    cur_strict_calls: afterCurStrict,
    mig_trans_ver: migArtifact.header.version,
    mig_trans_count: migArtifact.events.length,
    mig_trans_err_is_unsupp: transErr instanceof SessionFormatUnsupportedMigrationError && errMsg(transErr).includes('refuses the transformed artifact'),
    mig_cur_err_not_unsupp: !(curErr instanceof SessionFormatUnsupportedMigrationError) && errMsg(curErr) === 'current check failed',
    trans_calls: transRestoreCalls,
  })
  casePass(c)
}

case1()
case2()
case3()
case4()
rawStdoutLog('ALL_SPEC_PASS|4')
