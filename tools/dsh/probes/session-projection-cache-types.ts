import type {
  CheckpointIdentity,
  CheckpointRecord,
  Config,
  SessionProjectionCache,
} from '@deepseek-ai/dsh-session-projection-cache'
import {
  checkpointIdentity,
  checkpointRecord,
  checkpointRow,
  projectionCacheDomainSpec,
} from '@deepseek-ai/dsh-session-projection-cache'

type AssertAssignable<T, U extends T> = U

type _CheckIdentity = AssertAssignable<
  { createdAt: number; cwd?: string; formatVersion?: number; isSeeded?: boolean },
  CheckpointIdentity
>
type _CheckRecord = AssertAssignable<
  { identity: CheckpointIdentity; rows: Record<string, { ver: number; seq: number; val: unknown }> },
  CheckpointRecord
>
type _CheckConfig = AssertAssignable<{ writeEveryEvents: number; writeIntervalMs: number }, Config>
type _CheckService = SessionProjectionCache
type _CheckSpecName = typeof projectionCacheDomainSpec.name

void checkpointIdentity
void checkpointRecord
void checkpointRow
void (0 as unknown as _CheckIdentity)
void (0 as unknown as _CheckRecord)
void (0 as unknown as _CheckConfig)
void (0 as unknown as _CheckService)
void (0 as unknown as _CheckSpecName)
