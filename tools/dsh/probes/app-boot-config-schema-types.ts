import Schema from '@deepseek-ai/schemastery'
import { isNativeConfigSchema } from './rc/packages/boot/app-boot/src/config-schema/native.ts'
import { createPatternCheck } from './rc/packages/boot/app-boot/src/config-schema/pattern.ts'
import {
  createConfigProjector,
  LOADER_EXPRESSION_SCHEMA,
  type ConfigProjection,
} from './rc/packages/boot/app-boot/src/config-schema/projector.ts'
import { buildConfigSchemaDocument } from './rc/packages/boot/app-boot/src/config-schema/document.ts'
import type {
  CollectedConfigEntry,
  ConfigJsonSchema,
  ConfigJsonSchemaObject,
  ConfigSchemaDiagnostic,
  ConfigSchemaDump,
  ConfigSchemaEntry,
  NativeConfigSchema,
} from './rc/packages/boot/app-boot/src/config-schema/types.ts'

const s: NativeConfigSchema = Schema.string() as unknown as NativeConfigSchema
const okNative: boolean = isNativeConfigSchema(s)
const exprSchema: ConfigJsonSchemaObject = LOADER_EXPRESSION_SCHEMA
const patFn: (source: string, flags?: string) => boolean = await createPatternCheck()
const projFn: (root: NativeConfigSchema, prefix: string) => ConfigProjection = await createConfigProjector()
const proj: ConfigProjection = projFn(s, 'check')
const collected: CollectedConfigEntry[] = [{ path: '0', id: 'a', name: 'pkg-a', status: 'schema', native: s }]
const targets = new Map<string, CollectedConfigEntry>([['a', collected[0]!]])
const diags: ConfigSchemaDiagnostic[] = [{ level: 'warning', path: '0', message: 'note' }]
const dump: ConfigSchemaDump = await buildConfigSchemaDocument('default', collected, targets, diags)
const entry0: ConfigSchemaEntry | undefined = dump['x-cordis'].entries[0]
const def0: ConfigJsonSchema | undefined = dump.$defs.config0

if (!okNative || !exprSchema || !patFn('^a$', '') || !proj || !entry0 || def0 === undefined) {
  throw new Error('config-schema type probe unreachable runtime check')
}
