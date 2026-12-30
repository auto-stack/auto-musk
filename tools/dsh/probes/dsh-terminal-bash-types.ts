// Type probe for PLAN-188 (`@deepseek-ai/dsh-terminal-bash` Slice 2/2).
import { BashTerminalBackend, Config, PWSH_PROMPT_SETUP, apply, inject, name } from './rc/packages/terminal/terminal-bash/src/index.ts'
import type { TerminalLocalConfig } from './rc/packages/terminal/terminal-bash/src/index.ts'
import { LocalPtySession } from './rc/packages/terminal/terminal-bash/src/session.ts'

export type _Check = [
  typeof Config,
  typeof name,
  typeof inject,
  typeof PWSH_PROMPT_SETUP,
  typeof BashTerminalBackend,
  typeof apply,
  typeof LocalPtySession,
  TerminalLocalConfig,
]
