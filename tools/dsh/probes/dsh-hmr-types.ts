import type Hmr from './rc/packages/boot/hmr/src/index.ts'
import type { HmrConfig, PendingModule, ProfileReconciliation, Reload } from './rc/packages/boot/hmr/src/index.ts'

export type _Check = {
  hmr: typeof Hmr
  config: HmrConfig
  reload: Reload
  pending: PendingModule
  reconciliation: ProfileReconciliation
}
