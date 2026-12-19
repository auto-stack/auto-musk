import SessionStoreDefault, {
  adoptSessionEvent,
  appendPluginRecord,
  pluginRecordOf,
  Session,
  SessionForkError,
  SessionPreparation,
  SessionStore,
  snapshotSessionEvent,
} from '@deepseek-ai/dsh-session'
import type {
  SessionForkErrorCode,
  SessionForkSource,
  SessionPreparationOptions,
} from '@deepseek-ai/dsh-session'

export type TypeProbe = {
  defStore: typeof SessionStoreDefault
  clsStore: typeof SessionStore
  clsSession: typeof Session
  clsPrep: typeof SessionPreparation
  clsForkErr: typeof SessionForkError
  forkSrc: SessionForkSource
  forkCode: SessionForkErrorCode
  prepOpts: SessionPreparationOptions
  fnAdopt: typeof adoptSessionEvent
  fnSnap: typeof snapshotSessionEvent
  fnAppPlugin: typeof appendPluginRecord
  fnReadPlugin: typeof pluginRecordOf
}
