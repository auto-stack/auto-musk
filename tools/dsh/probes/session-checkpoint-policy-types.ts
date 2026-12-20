import type { Context } from '@deepseek-ai/cordis'
import { apply, inject, name } from '@deepseek-ai/dsh-session-checkpoint-policy'

const _name: 'session-checkpoint-policy' = name
const _inject: readonly string[] = inject
const _apply: (ctx: Context) => void = apply

void [_name, _inject, _apply]
