// Dual-side differential probe for `@deepseek-ai/dsh-util-time` Batch 1 (PLAN-227).
import {
  MIN_FOUR_DIGIT_YEAR_MS,
  MAX_FOUR_DIGIT_YEAR_MS,
  canonicalClientTimeZone,
  canonicalizeTimeZone,
  formatFourDigitYearInstant,
  fourDigitYearEpoch,
  isFourDigitYearInstant,
  parseLocalCalendar,
  parseOffsetInstant,
  resolveLocalInstant,
  Duration,
} from './rc/packages/util/time/src/index.ts'
import { RecurrenceInputError, parseRecurrence, recurrenceDecision } from './rc/packages/util/time/src/recurrence.ts'

function emit(caseId: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...payload })}`)
}

function case1(): void {
  const id = 'case_1_parse_local_and_offset'
  emit(id, 1, 'parse_local_and_offset', {
    minMs: MIN_FOUR_DIGIT_YEAR_MS,
    maxMs: MAX_FOUR_DIGIT_YEAR_MS,
    lOk: parseLocalCalendar('2026-03-08', '02:30:00'),
    lF1: parseLocalCalendar('2026-03-08', '02:30:00.5'),
    lF2: parseLocalCalendar('2026-03-08', '02:30:00.25'),
    lF3: parseLocalCalendar('2026-03-08', '02:30:00.123'),
    lBadDate: parseLocalCalendar('2026-3-08', '02:30:00'),
    lBadTime: parseLocalCalendar('2026-03-08', '02:30:00.1234'),
    lYear0: parseLocalCalendar('0000-03-08', '02:30:00'),
    lHour24: parseLocalCalendar('2026-03-08', '24:00:00'),
    lFeb30: parseLocalCalendar('2026-02-30', '02:30:00'),
    lFeb29No: parseLocalCalendar('2025-02-29', '02:30:00'),
    lFeb29Ok: parseLocalCalendar('2024-02-29', '02:30:00').kind,
    oZ: parseOffsetInstant('2026-03-08T02:30:00Z'),
    oPos: parseOffsetInstant('2026-03-08T02:30:00+08:00'),
    oNeg: parseOffsetInstant('2026-03-08T02:30:00-05:30'),
    oFrac: parseOffsetInstant('2026-03-08T02:30:00.5Z'),
    oBad: parseOffsetInstant('2026-03-08T02:30:00'),
    oYear0: parseOffsetInstant('0000-03-08T02:30:00Z'),
    oFeb30: parseOffsetInstant('2026-02-30T02:30:00Z'),
    oNegZero: parseOffsetInstant('2026-03-08T02:30:00-00:00'),
    oPosZero: parseOffsetInstant('2026-03-08T02:30:00+00:00'),
    oBadOff: parseOffsetInstant('2026-03-08T02:30:00+24:00'),
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_four_digit_year_and_format'
  emit(id, 1, 'four_digit_year_and_format', {
    eMid: fourDigitYearEpoch('2026-03-08T02:30:00.000Z'),
    eMin: fourDigitYearEpoch('0001-01-01T00:00:00.000Z'),
    eMax: fourDigitYearEpoch('9999-12-31T23:59:59.999Z'),
    eNoMs: fourDigitYearEpoch('2026-03-08T02:30:00Z'),
    eOffset: fourDigitYearEpoch('2026-03-08T02:30:00.000+00:00'),
    eYear0: fourDigitYearEpoch('0000-01-01T00:00:00.000Z'),
    eFeb30: fourDigitYearEpoch('2026-02-30T02:30:00.000Z'),
    eTrailing: fourDigitYearEpoch('2026-03-08T02:30:00.000Zx'),
    isMin: isFourDigitYearInstant(MIN_FOUR_DIGIT_YEAR_MS),
    isMax: isFourDigitYearInstant(MAX_FOUR_DIGIT_YEAR_MS),
    isBelow: isFourDigitYearInstant(MIN_FOUR_DIGIT_YEAR_MS - 1),
    isAbove: isFourDigitYearInstant(MAX_FOUR_DIGIT_YEAR_MS + 1),
    isFrac: isFourDigitYearInstant(0.5),
    isNaN: isFourDigitYearInstant(Number.NaN),
    fMin: formatFourDigitYearInstant(MIN_FOUR_DIGIT_YEAR_MS) ?? null,
    fMax: formatFourDigitYearInstant(MAX_FOUR_DIGIT_YEAR_MS) ?? null,
    fMid: formatFourDigitYearInstant(Date.parse('2026-03-08T02:30:00.000Z')) ?? null,
    fBelow: formatFourDigitYearInstant(MIN_FOUR_DIGIT_YEAR_MS - 1) ?? null,
    fAbove: formatFourDigitYearInstant(MAX_FOUR_DIGIT_YEAR_MS + 1) ?? null,
    fFrac: formatFourDigitYearInstant(0.5) ?? null,
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_timezone_and_resolve_local'
  const unsup = canonicalizeTimeZone('Not/A_Real_Zone')
  const areaOnly = canonicalizeTimeZone('Asia')
  emit(id, 1, 'timezone_and_resolve_local', {
    cUtc: canonicalClientTimeZone('UTC') ?? null,
    cSh: canonicalClientTimeZone('Asia/Shanghai') ?? null,
    cCq: canonicalClientTimeZone('Asia/Chongqing') ?? null,
    cUsE: canonicalClientTimeZone('US/Eastern') ?? null,
    cLon: canonicalClientTimeZone('Europe/London') ?? null,
    cEtcUtc: canonicalClientTimeZone('Etc/UTC') ?? null,
    cBlank: canonicalClientTimeZone('') ?? null,
    cPadL: canonicalClientTimeZone(' UTC') ?? null,
    cPadR: canonicalClientTimeZone('UTC ') ?? null,
    cAbbr: canonicalClientTimeZone('CST') ?? null,
    cOff: canonicalClientTimeZone('GMT+8') ?? null,
    cLow: canonicalClientTimeZone('utc') ?? null,
    cUnsup: canonicalClientTimeZone('Not/A_Real_Zone') ?? null,
    rBlank: canonicalizeTimeZone(''),
    rPad: canonicalizeTimeZone(' UTC'),
    rArea: areaOnly,
    rAreaHasCause: 'cause' in areaOnly,
    rUnsupKind: unsup.kind,
    rUnsupReason: unsup.kind === 'rejected' ? unsup.reason : '',
    rUnsupHasCause: 'cause' in unsup,
    rUnsupCauseName: unsup.kind === 'rejected' && unsup.cause instanceof Error ? unsup.cause.name : '',
    locNormal: resolveLocalInstant({ year: 2026, month: 3, day: 8, hour: 12, minute: 0, second: 0, millisecond: 0 }, 'America/New_York') ?? null,
    locGap: resolveLocalInstant({ year: 2026, month: 3, day: 8, hour: 2, minute: 30, second: 0, millisecond: 0 }, 'America/New_York') ?? null,
    locOverlap: resolveLocalInstant({ year: 2026, month: 11, day: 1, hour: 1, minute: 30, second: 0, millisecond: 0 }, 'America/New_York') ?? null,
    locUtc: resolveLocalInstant({ year: 2026, month: 3, day: 8, hour: 2, minute: 30, second: 0, millisecond: 0 }, 'UTC') ?? null,
  })
  console.log(`CASE_PASS|${id}`)
}

function case4(): void {
  const id = 'case_4_duration_and_recurrence'
  const d1 = Duration.fromMilliseconds(90_061_002.5)
  let negErr = ''
  try {
    Duration.fromMilliseconds(-1).decompose()
  } catch (e: unknown) {
    negErr = e instanceof Error ? e.name : 'other'
  }
  let infErr = ''
  try {
    Duration.fromMilliseconds(Number.POSITIVE_INFINITY)
  } catch (e: unknown) {
    infErr = e instanceof Error ? e.name : 'other'
  }
  let bigErr = ''
  try {
    Duration.fromMilliseconds(Number.MAX_SAFE_INTEGER + 1)
  } catch (e: unknown) {
    bigErr = e instanceof Error ? e.name : 'other'
  }
  const prOk = parseRecurrence(() => ({ ok: true }))
  const prRej = parseRecurrence(() => {
    throw new RecurrenceInputError('syntax', 'bad cron')
  })
  let prPassthrough = ''
  try {
    parseRecurrence(() => {
      throw new Error('boom')
    })
  } catch (e: unknown) {
    prPassthrough = e instanceof Error ? e.message : 'other'
  }
  const targetIso = '2026-03-08T02:30:00.000Z'
  const targetMs = Date.parse(targetIso)
  const decOk = recurrenceDecision(targetIso, targetMs + 1000)
  let decErr = ''
  try {
    recurrenceDecision(targetIso, targetMs - 1)
  } catch (e: unknown) {
    decErr = e instanceof Error ? e.name : 'other'
  }
  emit(id, 1, 'duration_and_recurrence', {
    d1: d1.decompose(),
    dMax: Duration.fromMilliseconds(Number.MAX_SAFE_INTEGER).decompose(),
    negErr,
    infErr,
    bigErr,
    prOk,
    prRej,
    prPassthrough,
    decOk,
    decErr,
  })
  console.log(`CASE_PASS|${id}`)
}

function main(): void {
  case1()
  case2()
  case3()
  case4()
  console.log('ALL_SPEC_PASS|4')
}

main()
