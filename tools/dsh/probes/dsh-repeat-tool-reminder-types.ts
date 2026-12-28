// Type-level probe for PLAN-156 (`@deepseek-ai/dsh-repeat-tool-reminder`).
import { Config, apply, name } from '@deepseek-ai/dsh-repeat-tool-reminder'

const _name: string = name
type _Check = [typeof Config, typeof apply]
void _name
export type { _Check }
