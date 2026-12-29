import type {
  RemoteErrorDetailsMap,
} from './rc/packages/typert/protocol/src/index.ts'
import type {
  CredentialsController,
  SettingsController,
  SettingsControllerInternals,
  SettingsDocumentOpenValue,
} from './rc/packages/api/settings-controller/src/index.ts'
import type { SettingsDocumentOpenValue as DirectOpenValue } from './rc/packages/api/settings-controller/src/types.ts'

type AssertEqual<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
type Assert<T extends true> = T

type _CheckOpenValue = Assert<AssertEqual<SettingsDocumentOpenValue, DirectOpenValue>>
type _CheckOpenProp = Assert<AssertEqual<SettingsDocumentOpenValue['opened'], true>>
type _CheckInternals = Assert<AssertEqual<SettingsControllerInternals['openTextFile'], ((path: string, signal: AbortSignal) => Promise<void>) | undefined>>
type _CheckSettingsRejected = Assert<AssertEqual<RemoteErrorDetailsMap['settings/rejected'], { readonly ns: string }>>
type _CheckSettingsConflict = Assert<AssertEqual<RemoteErrorDetailsMap['settings/conflict'], { readonly ns: string; readonly expected: number; readonly actual: number }>>
type _CheckCredentialRejected = Assert<AssertEqual<RemoteErrorDetailsMap['credential/rejected'], { readonly ref: string }>>

export type CheckControllers = {
  settings: SettingsController
  credentials: CredentialsController
}
