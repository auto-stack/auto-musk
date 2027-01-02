// Type-only verification probe for PLAN-276 (`@deepseek-ai/dsh-host-directory-picker-native`).
import NativeDirectoryPicker, {
  pickNativeDirectory,
  type DirectoryPickerInternals,
  type DirectoryPickerRunner,
} from './rc/packages/host/directory-picker-native/src/index.ts'
import {
  FOS_FORCEFILESYSTEM,
  FOS_NOCHANGEDIR,
  FOS_PICKFOLDERS,
  HRESULT_CANCELLED,
  runFolderDialog,
} from './rc/packages/host/directory-picker-native/src/win32-dialog-logic.ts'

export type CheckDirectoryPickerNativeTypes = [
  DirectoryPickerInternals,
  DirectoryPickerRunner,
]
export {
  FOS_FORCEFILESYSTEM,
  FOS_NOCHANGEDIR,
  FOS_PICKFOLDERS,
  HRESULT_CANCELLED,
  NativeDirectoryPicker,
  pickNativeDirectory,
  runFolderDialog,
}
