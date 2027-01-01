// Strict TypeScript type-surface probe for `@deepseek-ai/dsh-util-time` Batch 1 (PLAN-227).
import type {
  CronFields,
  InstantRejection,
  LocalCalendarRejection,
  LocalCalendarTime,
  RecurrenceOccurrence,
  RecurrenceRejection,
  RecurrenceResult,
  TimeZoneRejection,
} from './rc/packages/util/time/src/index.ts'
import {
  Duration,
  MAX_FOUR_DIGIT_YEAR_MS,
  MIN_FOUR_DIGIT_YEAR_MS,
  canonicalClientTimeZone,
  canonicalizeTimeZone,
  formatFourDigitYearInstant,
  fourDigitYearEpoch,
  isFourDigitYearInstant,
  parseLocalCalendar,
  parseOffsetInstant,
  resolveLocalInstant,
} from './rc/packages/util/time/src/index.ts'
import { RecurrenceInputError, parseRecurrence, recurrenceDecision } from './rc/packages/util/time/src/recurrence.ts'

export type _CheckTypes = {
  min: typeof MIN_FOUR_DIGIT_YEAR_MS
  max: typeof MAX_FOUR_DIGIT_YEAR_MS
  tz: typeof canonicalClientTimeZone
  cz: typeof canonicalizeTimeZone
  fmt: typeof formatFourDigitYearInstant
  ep: typeof fourDigitYearEpoch
  isEp: typeof isFourDigitYearInstant
  pl: typeof parseLocalCalendar
  po: typeof parseOffsetInstant
  rl: typeof resolveLocalInstant
  dur: typeof Duration
  rie: typeof RecurrenceInputError
  pr: typeof parseRecurrence
  rd: typeof recurrenceDecision
  t1: InstantRejection
  t2: LocalCalendarRejection
  t3: LocalCalendarTime
  t4: TimeZoneRejection
  t5: RecurrenceOccurrence
  t6: RecurrenceRejection
  t7: RecurrenceResult<CronFields>
}
