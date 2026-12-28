// Type-level probe for PLAN-155 (`@deepseek-ai/dsh-tool-call-timeout-policy`).
import { TOOL_TIMEOUT, apply, inject, name } from '@deepseek-ai/dsh-tool-call-timeout-policy'

const _code: string = TOOL_TIMEOUT
const _name: string = name
const _inj: readonly string[] = inject
type _Check = typeof apply
void _code; void _name; void _inj
export type { _Check }
