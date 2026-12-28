// Type-level probe for PLAN-158 (`@deepseek-ai/dsh-session-title-first-prompt-llm`).
import { Config, apply, inject, name } from '@deepseek-ai/dsh-session-title-first-prompt-llm'

const _name: string = name
type _Check = [typeof inject, typeof Config, typeof apply]
void _name
export type { _Check }
