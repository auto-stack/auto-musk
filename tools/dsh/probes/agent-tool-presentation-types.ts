import type { Context } from '@deepseek-ai/cordis'
import {
  Config,
  apply,
  inject,
  name,
} from './rc/packages/core/agent-tool-presentation/src/index.ts'

export type ProbeName = typeof name
export type ProbeInject = typeof inject
export type ProbeConfig = Config
export type ProbeConfigSchema = typeof Config
export type ProbeApply = typeof apply

export function typeCheck(ctx: Context): void {
  const cfg: Config = { mode: 'native' }
  apply(ctx, cfg)
  apply(ctx, { mode: 'ptc' })
}
