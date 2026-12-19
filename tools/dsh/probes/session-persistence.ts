import { Context } from '@deepseek-ai/cordis'
import { SESSION_FORMAT_VERSION, SessionId, SessionSeq } from '@deepseek-ai/dsh-session'
import {
  SessionAlreadyExistsError,
  SessionAlreadyOwnedError,
  SessionFormatUnsupportedError,
  SessionHandleClosedError,
  SessionOwnershipLostError,
  SessionPersistence,
  SessionPersistenceCorruptionError,
  SessionPersistenceNotFoundError,
  SessionPersistenceRevision,
  SessionReadOnlyError,
  assertContiguous,
  assertStoredId,
  assertVersion,
  materializeAppendBatch,
  materializeCreateHeader,
  sessionFormatVersionRefusal,
  validateStoredEvents,
} from '@deepseek-ai/dsh-session-persistence'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function captureErr(fn: () => unknown): { name: string; message: string; sessionId: string | null; locPath: string | null; hasCause: boolean } {
  try {
    fn()
    return { name: 'NONE', message: 'DID_NOT_THROW', sessionId: null, locPath: null, hasCause: false }
  } catch (err) {
    const e = err as { name?: string; message?: string; sessionId?: string; location?: { path?: string }; cause?: unknown }
    return {
      name: e.name ?? 'Error',
      message: e.message ?? String(err),
      sessionId: typeof e.sessionId === 'string' ? e.sessionId : null,
      locPath: e.location?.path ?? null,
      hasCause: 'cause' in e && e.cause !== undefined,
    }
  }
}

class MockPersistence extends SessionPersistence {
  async create(): Promise<never> { throw new Error('unused') }
  async open(): Promise<never> { throw new Error('unused') }
  async flush(): Promise<void> {}
  async stat(): Promise<undefined> { return undefined }
  async list(): Promise<[]> { return [] }
}

function makeHeader(id: string, version: number = SESSION_FORMAT_VERSION, createdAt = 1000) {
  return {
    version,
    id: SessionId(id),
    createdAt,
    cwd: '/repo',
    isSeeded: false,
  }
}

function case1(): void {
  const c = 'case_1_v01_revision_and_errors'
  const rev = SessionPersistenceRevision('rev-1')
  const eNotFound = new SessionPersistenceNotFoundError(SessionId('s-1'))
  const eExists = new SessionAlreadyExistsError(SessionId('s-1'))
  const eOwned = new SessionAlreadyOwnedError(SessionId('s-1'))
  const eRo = new SessionReadOnlyError(SessionId('s-1'), 'append')
  const eLost = new SessionOwnershipLostError(SessionId('s-1'))
  const eClosed = new SessionHandleClosedError(SessionId('s-1'), 'read')
  const eCorr = new SessionPersistenceCorruptionError('bad data', { cause: new Error('inner') })
  const eUnsup = new SessionFormatUnsupportedError('too new', { kind: 'jsonl', path: '/logs/s-1.jsonl' })

  trace(c, 1, 'revision_and_error_classes', {
    revValue: rev,
    eNotFound: { name: eNotFound.name, msg: eNotFound.message, id: eNotFound.sessionId },
    eExists: { name: eExists.name, msg: eExists.message, id: eExists.sessionId },
    eOwned: { name: eOwned.name, msg: eOwned.message, id: eOwned.sessionId },
    eRo: { name: eRo.name, msg: eRo.message, id: eRo.sessionId },
    eLost: { name: eLost.name, msg: eLost.message, id: eLost.sessionId },
    eClosed: { name: eClosed.name, msg: eClosed.message, id: eClosed.sessionId },
    eCorr: { name: eCorr.name, msg: eCorr.message, hasCause: eCorr.cause instanceof Error },
    eUnsup: { name: eUnsup.name, msg: eUnsup.message, locPath: eUnsup.location?.path ?? null },
  })

  const ctx1 = new Context()
  const ctx2 = new Context()
  const p1 = new MockPersistence(ctx1)
  const p2 = new MockPersistence(ctx2)
  trace(c, 2, 'version_refusal_and_identity', {
    newer: sessionFormatVersionRefusal('s-9', SESSION_FORMAT_VERSION + 1),
    older: sessionFormatVersionRefusal('s-9', SESSION_FORMAT_VERSION - 1),
    identityType: typeof p1.identity,
    identitiesDistinct: p1.identity !== p2.identity,
  })
  console.log(`CASE_PASS|${c}`)
}

function case2(): void {
  const c = 'case_2_v02_stored_id_and_version_gates'
  const okHeader = makeHeader('s-ok')
  const idOk = captureErr(() => assertStoredId(SessionId('s-ok'), okHeader))
  const idMismatch = captureErr(() => assertStoredId(SessionId('s-req'), okHeader))

  trace(c, 1, 'assert_stored_id', {
    idOkName: idOk.name,
    idMismatchName: idMismatch.name,
    idMismatchMsg: idMismatch.message,
  })

  const verOk = captureErr(() => assertVersion(okHeader))
  const verNew = captureErr(() => assertVersion(makeHeader('s-new', SESSION_FORMAT_VERSION + 1), { kind: 'jsonl', path: '/logs/s-new.jsonl' }))
  const verOld = captureErr(() => assertVersion(makeHeader('s-old', SESSION_FORMAT_VERSION - 1)))

  trace(c, 2, 'assert_version', {
    verOkName: verOk.name,
    verNew,
    verOld,
  })
  console.log(`CASE_PASS|${c}`)
}

function case3(): void {
  const c = 'case_3_v03_validate_stored_events_contract'
  const meta = makeHeader('s-ev')
  const arr = [
    {
      type: 'user/message',
      seq: SessionSeq(0),
      time: 1000,
      surfaceOp: 'append',
      data: { id: 'u-1', role: 'user', content: [{ type: 'text', text: 'hi' }], source: { kind: 'user' } },
    },
    { type: 'turn/end', seq: SessionSeq(1), time: 1001, data: { turn: 1, reason: 'custom/plugin-reason' } },
  ]
  const out = validateStoredEvents(meta, arr as never)
  const sameArr = out === arr
  const frozen0 = Object.isFrozen(out[0]?.data)
  const frozen1 = Object.isFrozen(out[1])

  const ignArr = [
    { type: 'future/optional', seq: SessionSeq(0), time: 1000, data: { ok: true }, ignorable: true },
  ]
  const ignOut = validateStoredEvents(meta, ignArr as never)

  trace(c, 1, 'adopt_inplace_and_ignorable', {
    sameArr,
    frozen0,
    frozen1,
    ignLen: ignOut.length,
    ignType: ignOut[0]?.type ?? null,
  })

  const unkErr = captureErr(() => validateStoredEvents(meta, [
    { type: 'future/required', seq: SessionSeq(2), time: 1002, data: {} },
  ] as never, { kind: 'jsonl', path: '/logs/s-ev.jsonl' }))
  const fbErr = captureErr(() => validateStoredEvents(meta, [
    { type: 'request/header', seq: SessionSeq(3), time: 1003, data: { reason: 'fallback' } },
  ] as never))
  const corrErr = captureErr(() => validateStoredEvents(meta, [
    {
      type: 'user/message',
      seq: SessionSeq(0),
      time: 1000,
      surfaceOp: 'append',
      data: { id: 'u-bad', role: 'assistant', content: [{ type: 'text', text: 'hi' }], source: { kind: 'user' } },
    },
  ] as never))

  trace(c, 2, 'refusals_and_corruption', {
    unkErr,
    fbErr,
    corrErrName: corrErr.name,
    corrErrHasCause: corrErr.hasCause,
  })
  console.log(`CASE_PASS|${c}`)
}

function case4(): void {
  const c = 'case_4_v04_materialize_and_contiguity'
  const hdr = makeHeader('s-mat')
  const snappedHdr = materializeCreateHeader(hdr)
  const hdrDetached = snappedHdr !== hdr
  const badHdrJson = captureErr(() => materializeCreateHeader({ ...hdr, bad: () => 1 } as never))
  const badHdrTime = captureErr(() => materializeCreateHeader(makeHeader('s-mat', SESSION_FORMAT_VERSION, -5)))

  const batch = [{ type: 'turn/start', seq: SessionSeq(0), time: 1000, data: { turn: 1 } }]
  const snappedBatch = materializeAppendBatch(batch as never)
  const batchDetached = snappedBatch !== batch
  const badBatch = captureErr(() => materializeAppendBatch([{ type: 'turn/start', seq: SessionSeq(0), time: 1000, data: { fn: () => 1 } }] as never))

  trace(c, 1, 'materialize_header_and_batch', {
    hdrDetached,
    badHdrJsonName: badHdrJson.name,
    badHdrJsonMsg: badHdrJson.message,
    badHdrTimeName: badHdrTime.name,
    badHdrTimeMsg: badHdrTime.message,
    batchDetached,
    badBatchName: badBatch.name,
    badBatchMsg: badBatch.message,
  })

  const okContig = captureErr(() => assertContiguous(SessionId('s-c'), [
    { type: 'turn/start', seq: SessionSeq(2), time: 1, data: { turn: 1 } },
    { type: 'step/start', seq: SessionSeq(3), time: 2, data: { turn: 1, step: 1 } },
  ] as never, 2))
  const staleErr = captureErr(() => assertContiguous(SessionId('s-c'), [
    { type: 'turn/start', seq: SessionSeq(1), time: 1, data: { turn: 1 } },
  ] as never, 2))
  const gapErr = captureErr(() => assertContiguous(SessionId('s-c'), [
    { type: 'turn/start', seq: SessionSeq(2), time: 1, data: { turn: 1 } },
    { type: 'step/start', seq: SessionSeq(4), time: 2, data: { turn: 1, step: 1 } },
  ] as never, 2))

  trace(c, 2, 'assert_contiguous', {
    okContigName: okContig.name,
    staleErrMsg: staleErr.message,
    gapErrMsg: gapErr.message,
  })
  console.log(`CASE_PASS|${c}`)
}

function main(): void {
  case1()
  case2()
  case3()
  case4()
  console.log('ALL_SPEC_PASS|4')
}

main()
