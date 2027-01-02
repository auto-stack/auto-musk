// Type-only verification probe for PLAN-271 (`@deepseek-ai/dsh-tmux-context`).
import {
  Config,
  apply,
  inject,
  name,
  type Config as TmuxContextConfig,
} from './rc/packages/context/tmux-context/src/index.ts'

export type CheckTmuxContextTypes = [TmuxContextConfig]
export { Config, apply, inject, name }
