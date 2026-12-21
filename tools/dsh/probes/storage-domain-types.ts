import type {
  Domain,
  DomainChanged,
  DomainErrorCode,
  DomainErrorOptions,
  DomainGlobal,
  DomainGlobalSpec,
  DomainSpec,
  DomainTableSpec,
  InvalidRecordDetail,
  KvTable,
} from '@deepseek-ai/dsh-storage-domain'
import {
  DomainError,
  apply,
  defineDomain,
  descriptorOf,
  domainTable,
  inject,
  name,
} from '@deepseek-ai/dsh-storage-domain'

const _code: DomainErrorCode = 'already-open'
const _detail: InvalidRecordDetail = { table: 'items', key: 'k1' }
const _opts: DomainErrorOptions = { detail: _detail }
const _err: DomainError = new DomainError(_code, 'dup', _opts)
type _Checks = [
  Domain<DomainSpec>,
  DomainChanged,
  DomainGlobal<unknown>,
  DomainGlobalSpec<unknown>,
  DomainTableSpec,
  KvTable<string, unknown>,
  typeof apply,
  typeof defineDomain,
  typeof descriptorOf,
  typeof domainTable,
  typeof inject,
  typeof name,
]
void [_err]
