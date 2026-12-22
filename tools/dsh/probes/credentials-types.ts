import type {
  ApiKeyRecord,
  CredentialInfo,
  CredentialKey,
  CredentialRecord,
  CredentialRecordEntry,
  CredentialRecordInfo,
  CredentialRef,
  GrantRecord,
  ResolvedCredential,
} from '@deepseek-ai/dsh-credentials'
import {
  CredentialProvider,
  credentialKey,
  credentialKeyId,
  credentialKeyScope,
  credentialRef,
  isCredentialKeySegment,
  isCredentialRefName,
  parseCredentialKey,
} from '@deepseek-ai/dsh-credentials'

type AssertAssignable<T, U extends T> = U

type _CheckRef = CredentialRef
type _CheckKey = CredentialKey
type _CheckRec = AssertAssignable<CredentialRecord, ApiKeyRecord | GrantRecord>
type _CheckInfo = AssertAssignable<{ configured: boolean; writable: boolean; source?: string; masked?: string }, CredentialInfo>
type _CheckResolved = AssertAssignable<{ value: string; source: string }, ResolvedCredential>
type _CheckRecInfo = AssertAssignable<{ configured: boolean; writable: boolean; kind?: 'api-key' | 'grant' }, CredentialRecordInfo>
type _CheckRecEntry = AssertAssignable<{ key: CredentialKey; kind: 'api-key' | 'grant' }, CredentialRecordEntry>
type _CheckSvc = typeof CredentialProvider

void credentialKey
void credentialKeyId
void credentialKeyScope
void credentialRef
void isCredentialKeySegment
void isCredentialRefName
void parseCredentialKey
void (0 as unknown as _CheckRef)
void (0 as unknown as _CheckKey)
void (0 as unknown as _CheckRec)
void (0 as unknown as _CheckInfo)
void (0 as unknown as _CheckResolved)
void (0 as unknown as _CheckRecInfo)
void (0 as unknown as _CheckRecEntry)
void (0 as unknown as _CheckSvc)
