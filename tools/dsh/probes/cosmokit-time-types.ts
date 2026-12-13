import { Time } from './rc/vendor/cosmokit/src/time.ts'

const cMs: number = Time.millisecond
const cSec: number = Time.second
const cMin: number = Time.minute
const cHour: number = Time.hour
const cDay: number = Time.day
const cWeek: number = Time.week

Time.setTimezoneOffset(Time.getTimezoneOffset())
const gdn1: number = Time.getDateNumber()
const gdn2: number = Time.getDateNumber(0)
const gdn3: number = Time.getDateNumber(new Date(), -480)
const fdn1: Date = Time.fromDateNumber(19783)
const fdn2: Date = Time.fromDateNumber(19783, 0)
const pt1: number = Time.parseTime('1h30m')
const pd1: Date = Time.parseDate('12:00:00')
const fmt1: string = Time.format(1500)
const dig1: string = Time.toDigits(7)
const dig2: string = Time.toDigits(7, 3)
const tpl1: string = Time.template('yyyy-MM-dd')
const tpl2: string = Time.template('yyyy-MM-dd', new Date())

// @ts-expect-error setTimezoneOffset expects number
Time.setTimezoneOffset('0')

// @ts-expect-error parseTime expects string
Time.parseTime(123)

// @ts-expect-error format expects number
Time.format('1s')

// @ts-expect-error template expects string pattern
Time.template(123)

export {
  cMs,
  cSec,
  cMin,
  cHour,
  cDay,
  cWeek,
  gdn1,
  gdn2,
  gdn3,
  fdn1,
  fdn2,
  pt1,
  pd1,
  fmt1,
  dig1,
  dig2,
  tpl1,
  tpl2,
}
