// Type-only verification probe for PLAN-275 (`@deepseek-ai/dsh-host-directory-picker-auto`).
import {
  BACKEND_PACKAGES,
  SURFACE_PACKAGES,
  apply,
  canExecute,
  hasLinuxChooserBinary,
  inject,
  name,
  resolveDirectoryPickerBackend,
  type DirectoryPickerBackendKind,
  type DirectoryPickerEnv,
  type DirectoryPickerHostFacts,
} from './rc/packages/host/directory-picker-auto/src/index.ts'

export type CheckDirectoryPickerAutoTypes = [
  DirectoryPickerBackendKind,
  DirectoryPickerEnv,
  DirectoryPickerHostFacts,
]
export {
  BACKEND_PACKAGES,
  SURFACE_PACKAGES,
  apply,
  canExecute,
  hasLinuxChooserBinary,
  inject,
  name,
  resolveDirectoryPickerBackend,
}
