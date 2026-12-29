// Static type probe for PLAN-169 (`@deepseek-ai/dsh-tool-pwsh-persistent`).
import { apply, Config, inject, name } from '@deepseek-ai/dsh-tool-pwsh-persistent'
import type { Context } from '@deepseek-ai/cordis'

export function checkTypes(ctx: Context) {
  const cfg: Config = Config({})
  const n: string = name
  const inj: string[] = inject
  apply(ctx, cfg)
  return { n, inj, cfg }
}
