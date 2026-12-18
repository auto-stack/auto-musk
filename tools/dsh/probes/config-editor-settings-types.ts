import Schema from '@deepseek-ai/schemastery'
import { Context } from '@deepseek-ai/cordis'
import { ConfigEditor } from './rc/packages/boot/config-editor/src/index.ts'
import {
  redactSecrets,
  type RedactedSecret,
  type RedactedValue,
  type SettingsNamespace,
  type SettingsDescriptor,
  type SettingsDescribeOptions,
  type SettingsConflictError,
  type SettingsPathOp,
  SettingsForms,
} from './rc/packages/settings/settings/src/index.ts'
import {
  plainConfig,
  volatileForm,
  projectForm,
  isVolatilePath,
} from './rc/packages/settings/settings/src/schema.ts'
import type {
  SettingsSecretView,
  SettingsNamespaceView,
  SettingsPathOpView,
  SettingsDescribeValue,
} from './rc/packages/settings/settings/src/types.ts'

const s = Schema.object({
  endpoint: Schema.string().default('https://api.example'),
  apiKey: Schema.string().role('secret'),
  token: Schema.string().volatile(),
})

const vForm = volatileForm(s)
const pCfg = plainConfig({ a: 1, b: '${{ env.X }}' })
const proj = projectForm(s, { endpoint: 'x', token: 'v' })
const isVol: boolean = isVolatilePath(s, ['token'])
const red: RedactedValue = redactSecrets(s as Schema<never>, { apiKey: 'sk-1' })
const secList: RedactedSecret[] = red.secrets
const ns: SettingsNamespace = 'demo' as SettingsNamespace
const op: SettingsPathOp = { op: 'set', path: ['token'], value: 'new' }
const opView: SettingsPathOpView = { op: 'set', path: ['token'], value: 'new' }
const secView: SettingsSecretView = { path: ['apiKey'], set: true }
const nsView: SettingsNamespaceView = {
  autoGenerate: true,
  ns: 'demo',
  schema: {},
  value: { endpoint: 'x' },
  base: {},
  user: {},
  applies: 'live',
  secrets: [secView],
  revision: 1,
}
const descVal: SettingsDescribeValue = {
  writable: true,
  hasDocument: true,
  namespaces: [nsView],
}
const descOpts: SettingsDescribeOptions = { redactSecrets: true }
const ctx = new Context()

void ConfigEditor
void SettingsForms
void vForm
void pCfg
void proj
void isVol
void secList
void op
void opView
void nsView
void descVal
void descOpts
void (null as unknown as SettingsDescriptor)
void (null as unknown as SettingsConflictError)
void ctx
