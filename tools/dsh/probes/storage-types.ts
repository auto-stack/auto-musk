import type {
  KvFacet,
  KvUnit,
  KvUnitDescriptor,
  StorageBackend,
  StorageErrorCode,
} from '@deepseek-ai/dsh-storage'
import Storage, {
  BackendRegistry,
  StorageError,
  UNIT_NAME_RE,
  storageBackendServiceKey,
} from '@deepseek-ai/dsh-storage'

const _code: StorageErrorCode = 'backend-not-found'
const _err: StorageError = new StorageError(_code, 'missing')
const _reg: BackendRegistry = new BackendRegistry()
const _re: RegExp = UNIT_NAME_RE
const _key: string = storageBackendServiceKey('json')
const _backend: StorageBackend = { close: async () => {} }
type _Checks = [KvFacet, KvUnit, KvUnitDescriptor, typeof Storage]
void [_err, _reg, _re, _key, _backend]
