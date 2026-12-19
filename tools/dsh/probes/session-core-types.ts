import type {
  EpochHeader,
  OptionalSessionSeq,
  SessionEvent,
  SessionEventInput,
  SessionId,
  SessionLogOffset,
  SessionSeq,
  SessionSeqCursor,
} from './rc/packages/core/session/src/types.ts'
import type { EncodedSeq } from './rc/packages/core/session/src/seq-ranges.ts'
import type { OpenTurnCloseCause } from './rc/packages/core/session/src/repair.ts'
import {
  buildForkSeed,
  canonicalHeader,
  decodeSeqRanges,
  encodeSeqRanges,
  foldRequestHeader,
  headerEquals,
  interruptedTurnClosers,
  KNOWN_SESSION_EVENT_TYPES,
  SESSION_FORMAT_VERSION,
  SessionId as makeSessionId,
  SessionLogOffset as makeSessionLogOffset,
  SessionSeq as makeSessionSeq,
  TOOL_NOT_STARTED,
  TOOL_OUTCOME_UNKNOWN,
  ToolCallRecovery,
} from '@deepseek-ai/dsh-session'
import { MESSAGE_PROJECTION_EVENT_TYPES } from './rc/packages/core/session/src/known-event-types.ts'
import { ToolHistoryProjection } from './rc/packages/core/session/src/tool-history.ts'
import { openTurnClosers } from './rc/packages/core/session/src/repair.ts'

export type TypeProbe = {
  id: SessionId
  seq: SessionSeq
  off: SessionLogOffset
  cur: SessionSeqCursor
  opt: OptionalSessionSeq
  enc: EncodedSeq
  hdr: EpochHeader
  ev: SessionEvent
  inp: SessionEventInput
  cause: OpenTurnCloseCause
  ver: typeof SESSION_FORMAT_VERSION
  known: typeof KNOWN_SESSION_EVENT_TYPES
  proj: typeof MESSAGE_PROJECTION_EVENT_TYPES
  notStarted: typeof TOOL_NOT_STARTED
  unknown: typeof TOOL_OUTCOME_UNKNOWN
  fnSeq: typeof makeSessionSeq
  fnOff: typeof makeSessionLogOffset
  fnId: typeof makeSessionId
  fnEnc: typeof encodeSeqRanges
  fnDec: typeof decodeSeqRanges
  fnCanon: typeof canonicalHeader
  fnEq: typeof headerEquals
  fnFold: typeof foldRequestHeader
  fnHist: typeof ToolHistoryProjection
  fnRec: typeof ToolCallRecovery
  fnOpen: typeof openTurnClosers
  fnInt: typeof interruptedTurnClosers
  fnFork: typeof buildForkSeed
}
