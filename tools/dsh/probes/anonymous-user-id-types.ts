import {
  ANONYMOUS_USER_ID_FILE_NAME,
  getOrCreateAnonymousUserId,
  type AnonymousUserId,
  type AnonymousUserIdOptions,
} from './rc/packages/identity/anonymous-user-id/src/index.ts'

export function checkSignatures(): void {
  const f: string = ANONYMOUS_USER_ID_FILE_NAME
  const opts: AnonymousUserIdOptions = { env: { DSH_HOME: '/tmp' }, randomUUID: () => '01234567-89ab-4cde-8f01-23456789abcd' }
  const id: AnonymousUserId = getOrCreateAnonymousUserId(opts)
  const id2: AnonymousUserId = getOrCreateAnonymousUserId()
  void [f, id, id2]
}
