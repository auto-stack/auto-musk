// Type-check probe for PLAN-167 (`@deepseek-ai/dsh-tool-pwsh`).
import type { Config } from '@deepseek-ai/dsh-tool-pwsh'
import { apply, inject, name } from '@deepseek-ai/dsh-tool-pwsh'

export type CheckToolPwshTypes = [Config, typeof name, typeof inject, typeof apply]
