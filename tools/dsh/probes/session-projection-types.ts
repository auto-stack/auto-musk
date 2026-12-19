import {
  SessionProjectionRegistry,
  type ProjectionCheckpoint,
  type ProjectionCheckpointRow,
  type ProjectionDefinition,
  type ProjectionHandle,
  type ProjectionKeySelection,
  type ProjectionSnapshot,
  type SessionProjectionMap,
  type SessionProjectionSummaryExcluded,
  type SessionProjectionSummaryValues,
  type SessionProjectionViewValue,
  type SessionProjectionViewValues,
} from '@deepseek-ai/dsh-session-projection'

export type Check053 = [
  SessionProjectionRegistry,
  ProjectionCheckpoint,
  ProjectionCheckpointRow,
  ProjectionDefinition<string, number>,
  ProjectionHandle<number>,
  ProjectionKeySelection,
  ProjectionSnapshot,
  SessionProjectionMap,
  SessionProjectionSummaryExcluded<string>,
  SessionProjectionSummaryValues,
  SessionProjectionViewValue<string>,
  SessionProjectionViewValues,
]
