// Type-check probe for PLAN-195 (`@deepseek-ai/dsh-tool-bash`).
import type { Config } from '@deepseek-ai/dsh-tool-bash'
import { apply, inject, name } from '@deepseek-ai/dsh-tool-bash'

export type CheckToolBashTypes = [Config, typeof name, typeof inject, typeof apply]
