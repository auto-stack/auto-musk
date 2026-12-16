declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import Schema from '@deepseek-ai/schemastery'
import { redactSecrets, type RedactedSecret, type RedactedValue } from './rc/packages/settings/settings/src/redact.ts'

const Profile = Schema.object({
  apiKey: Schema.string().role('secret'),
  baseURL: Schema.string(),
})

const out: RedactedValue = redactSecrets(Profile as Schema<never>, { apiKey: 'k', baseURL: 'https://x' })
const list: RedactedSecret[] = out.secrets
const firstPath: string[] | undefined = list[0]?.path
const firstSet: boolean | undefined = list[0]?.set

void [out.value, firstPath, firstSet]
