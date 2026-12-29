// Type-check probe for PLAN-165 (`@deepseek-ai/dsh-tool-str-replace-editor`).
import type { Config } from '@deepseek-ai/dsh-tool-str-replace-editor'
import { apply, inject, name } from '@deepseek-ai/dsh-tool-str-replace-editor'

export type CheckTsreTypes = [Config, typeof name, typeof inject, typeof apply]
