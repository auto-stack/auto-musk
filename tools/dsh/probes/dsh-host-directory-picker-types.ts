import DirectoryPickerDefault, {
  DirectoryPicker,
  DirectoryPickerError,
  type DirectoryEntry,
  type DirectoryListing,
  type DirectoryPickerBrowseCapability,
  type DirectoryPickerCapabilities,
  type DirectoryPickerCapability,
  type DirectoryPickerErrorCode,
  type DirectoryPickerNativeCapability,
} from './rc/packages/host/directory-picker/src/index.ts'

export function checkSignatures(
  entry: DirectoryEntry,
  listing: DirectoryListing,
  browse: DirectoryPickerBrowseCapability,
  caps: DirectoryPickerCapabilities,
  cap: DirectoryPickerCapability,
  code: DirectoryPickerErrorCode,
  nat: DirectoryPickerNativeCapability,
): void {
  const err = new DirectoryPickerError(code, entry.path, 'msg')
  void [DirectoryPickerDefault, DirectoryPicker, err, listing, browse, caps, cap, nat]
}
