import {
  CREDENTIALS_FILENAME,
  DOCUMENT_VERSION,
  LocalCredentialProvider,
  parseCredentialsDocument,
  renderFlatLayoutMigration,
  resolveSpec,
  type Config,
  type CredentialsDocument,
} from './rc/packages/credentials/credentials-local/src/index.ts'

type AssertEqual<A, B> =
  (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
type Assert<T extends true> = T

type _CheckFile = Assert<AssertEqual<typeof CREDENTIALS_FILENAME, '.credentials.yaml'>>
type _CheckVer = Assert<AssertEqual<typeof DOCUMENT_VERSION, 1>>
type _CheckDocKeys = Assert<AssertEqual<keyof CredentialsDocument, 'refs' | 'records' | 'ignoredKeys'>>
type _CheckConfig = Config

export function checkProbeTypes(cfg: _CheckConfig): {
  spec: ReturnType<typeof resolveSpec>
  doc: ReturnType<typeof parseCredentialsDocument>
  mig: ReturnType<typeof renderFlatLayoutMigration>
  ctor: typeof LocalCredentialProvider
} {
  return {
    spec: resolveSpec(cfg),
    doc: parseCredentialsDocument('', '/tmp/.credentials.yaml'),
    mig: renderFlatLayoutMigration(''),
    ctor: LocalCredentialProvider,
  }
}
