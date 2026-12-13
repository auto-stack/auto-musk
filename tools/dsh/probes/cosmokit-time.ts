import assert from 'node:assert/strict'
import { Time } from './rc/vendor/cosmokit/src/time.ts'

// Capture real initial state right after module load (before any test mutation).
const INIT_TZ_OFFSET = Time.getTimezoneOffset()
const REAL_CLOCK_NOW_MS = Date.now()
const RESOLVED_LOCALE = Intl.DateTimeFormat().resolvedOptions().locale
const RESOLVED_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone

function withFixedClock<T>(fixedMs: number, fn: () => T): T {
  const RealDate = globalThis.Date
  class MockDate extends RealDate {
    constructor(...args: any[]) {
      if (args.length === 0) {
        super(fixedMs)
      } else {
        super(...(args as [any]))
      }
    }
    static now(): number {
      return fixedMs
    }
  }
  globalThis.Date = MockDate as DateConstructor
  try {
    return fn()
  } finally {
    globalThis.Date = RealDate
  }
}

function dateResultLabel(d: Date): string {
  const t = d.getTime()
  return Number.isNaN(t) ? 'NaN' : String(Math.trunc(t))
}

function runCase1() {
  const c = 'case_1_v01_constants_tz_and_date_number'
  const origTz = INIT_TZ_OFFSET
  const realExpectedTz = new Date().getTimezoneOffset()
  assert.equal(origTz, realExpectedTz)

  const constants = [
    Time.millisecond,
    Time.second,
    Time.minute,
    Time.hour,
    Time.day,
    Time.week,
  ]

  // Verify explicit 0 offset is never overwritten by module timezoneOffset.
  Time.setTimezoneOffset(-480)
  const crossTz = Time.getTimezoneOffset()
  const gdnNeg1Zero = Time.getDateNumber(-1, 0)
  assert.equal(gdnNeg1Zero, -1)

  const utcMid2024_03_01 = Date.UTC(2024, 2, 1, 0, 0, 0, 0) // 2024-03-01T00:00:00.000Z
  const utcMidMinus480 = Date.UTC(2024, 1, 29, 16, 0, 0, 0) // local 2024-03-01 00:00 in UTC+8 (offset -480)
  const utcMidPlus330 = Date.UTC(2024, 2, 1, 5, 30, 0, 0) // local 2024-03-01 00:00 in UTC-5:30 (offset +330)

  const boundaryNums = [
    // offset = 0
    Time.getDateNumber(utcMid2024_03_01 - 1, 0),
    Time.getDateNumber(utcMid2024_03_01, 0),
    Time.getDateNumber(new Date(utcMid2024_03_01), 0),
    // offset = -480 (explicit)
    Time.getDateNumber(utcMidMinus480 - 1, -480),
    Time.getDateNumber(utcMidMinus480, -480),
    // offset = -480 (implicit via module state setTimezoneOffset(-480))
    Time.getDateNumber(utcMidMinus480 - 1),
    Time.getDateNumber(utcMidMinus480),
    // offset = 330
    Time.getDateNumber(utcMidPlus330 - 1, 330),
    Time.getDateNumber(utcMidPlus330, 330),
    // zero & negative offsets
    Time.getDateNumber(-1, -480),
  ]

  const fromVals = [
    Time.fromDateNumber(gdnNeg1Zero, 0).getTime(),
    Time.fromDateNumber(19783, 0).getTime(),
    Time.fromDateNumber(19783, -480).getTime(),
    Time.fromDateNumber(19783, 330).getTime(),
    Time.fromDateNumber(19783).getTime(),
  ]

  // Switch module state to 330 and verify implicit getDateNumber/fromDateNumber sees it.
  Time.setTimezoneOffset(330)
  const switchedTz = Time.getTimezoneOffset()
  const switchedGdn = Time.getDateNumber(utcMidPlus330)
  const switchedFrom = Time.fromDateNumber(19783).getTime()

  // Restore original timezoneOffset.
  Time.setTimezoneOffset(origTz)

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'constants_tz_and_date_number',
        constants,
        init_tz_matches_os: origTz === realExpectedTz,
        cross_tz: crossTz,
        gdn_neg1_zero: gdnNeg1Zero,
        boundary_nums: boundaryNums,
        from_vals: fromVals,
        switched_tz: switchedTz,
        switched_gdn: switchedGdn,
        switched_from: switchedFrom,
        restored_tz_matches: Time.getTimezoneOffset() === origTz,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase2() {
  const c = 'case_2_v02_parse_time_and_fixed_clock_parse_date'
  const ptInputs = [
    '1h30m0.5s',
    '1week2days',
    '1w2d3h4m5s',
    '2mins3secs',
    '1minute2seconds',
    '1min',
    '1.5hours',
    '1ms',
    '1s1m',
    '1m1m',
    ' 1s',
    '',
    '0s',
    '1ws',
    '2hours1day',
  ]
  const ptVals = ptInputs.map(s => Math.trunc(Time.parseTime(s)))
  assert.equal(Time.parseTime('1h30m0.5s'), 5400500)

  const fixedMs = Date.UTC(2024, 1, 29, 16, 5, 9, 7) // 1709222709007 (leap day UTC)
  const pdInputs = [
    '1s',
    '0s',
    '',
    '12:34:56',
    '08:05',
    '2-9-12:34:56',
    '2-29-12:34:56',
    '02-29-12:34:56',
    '2024-02-29T16:05:09.007Z',
    '2024-02-29T16:05:09Z',
    '2024-02-29',
    '2024-02-30',
    '2024-13-01',
    'not-a-date',
  ]
  const pdVals = withFixedClock(fixedMs, () => pdInputs.map(s => dateResultLabel(Time.parseDate(s))))

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'parse_time_and_parse_date',
        parse_time: ptVals,
        parse_date: pdVals,
        locale_tag_present: RESOLVED_LOCALE.length > 0 && RESOLVED_TZ.length > 0,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase3() {
  const c = 'case_3_v03_format_rounding_digits_and_template'
  const fmtInputs = [
    // 1000 threshold +/- 1 & both signs + rounding half toward +Inf
    999,
    1000,
    1001,
    -999,
    -1000,
    -1001,
    1500,
    -1500,
    -500,
    0,
    // 59500 (minute - second / 2)
    59499,
    59500,
    59501,
    -59499,
    -59500,
    -59501,
    // 3570000 (hour - minute / 2)
    3569999,
    3570000,
    3570001,
    -3569999,
    -3570000,
    -3570001,
    // 84600000 (day - hour / 2)
    84599999,
    84600000,
    84600001,
    -84599999,
    -84600000,
    -84600001,
  ]
  const fmtOut = fmtInputs.map(ms => Time.format(ms))
  assert.equal(Time.format(-1500), '-1s')
  assert.equal(Time.format(1500), '2s')
  assert.equal(Time.format(59500), '1m')
  assert.equal(Time.format(3570000), '1h')
  assert.equal(Time.format(84600000), '1d')

  const digitsOut = [
    Time.toDigits(7),
    Time.toDigits(7, 3),
    Time.toDigits(12, 2),
    Time.toDigits(1234, 2),
    Time.toDigits(0, 4),
  ]

  // Use local calendar dates explicitly so both leap day and year boundaries are exact in local TZ.
  const leapLocal = new Date(2024, 1, 29, 23, 59, 59, 7)
  const yearEndLocal = new Date(2023, 11, 31, 23, 59, 59, 7)
  const yearStartLocal = new Date(2024, 0, 1, 0, 0, 0, 7)
  const tplStr = 'yyyy-yy-MM-dd hh:mm:ss.SSS yyyy hh'
  const tplOut = [
    Time.template(tplStr, leapLocal),
    Time.template(tplStr, yearEndLocal),
    Time.template(tplStr, yearStartLocal),
    Time.template('yyyy/MM/dd', leapLocal),
  ]

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'format_digits_and_template',
        format_out: fmtOut,
        digits_out: digitsOut,
        tpl_out: tplOut,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase4() {
  const c = 'case_4_v04_logger_console_real_and_fixed_clock'
  // Real wall-clock smoke mirroring vendor/logger-console/src/shared.ts:79,93
  const realTpl = Time.template('yyyy-MM-dd hh:mm:ss.SSS')
  const realDiff = ' +' + Time.format(1500)
  const realYear = Number(realTpl.slice(0, 4))
  const realFormatOk =
    realTpl.length === 23 &&
    realTpl[4] === '-' &&
    realTpl[7] === '-' &&
    realTpl[10] === ' ' &&
    realTpl[13] === ':' &&
    realTpl[16] === ':' &&
    realTpl[19] === '.' &&
    realYear >= 2024 &&
    REAL_CLOCK_NOW_MS > 1700000000000 &&
    realDiff === ' +2s'
  assert.equal(realFormatOk, true)

  // Deterministic logger-console shared.ts render lines at fixed timestamp
  const fixedLogDate = new Date(2024, 1, 29, 8, 9, 5, 7)
  const logTime = Time.template('yyyy-MM-dd hh:mm:ss.SSS', fixedLogDate)
  const logDiffs = [Time.format(0), Time.format(999), Time.format(59500), Time.format(-1500)].map(
    d => ' +' + d,
  )

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'logger_console_real_and_fixed',
        real_smoke_ok: realFormatOk,
        fixed_log_time: logTime,
        fixed_log_diffs: logDiffs,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

runCase1()
runCase2()
runCase3()
runCase4()
console.log('ALL_SPEC_PASS|4')
