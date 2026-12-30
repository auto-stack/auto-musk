// Type probe for PLAN-187 (`@deepseek-ai/dsh-terminal-bash` Slice 1/2).
import { Config, DEFAULT_BASH_ARGS, DEFAULT_BASH_SHELL, DEFAULT_PWSH_ARGS, resolveConfig, validateConfig, type ResolvedConfig, type ShellDialect } from './rc/packages/terminal/terminal-bash/src/config.ts'
import { CONTROLLED_PROMPT, PROMPT_MARKER_PREFIX, TerminalSanitizer, normalizeTerminalText, type SanitizedChunk } from './rc/packages/terminal/terminal-bash/src/sanitize.ts'

export type _TerminalBashCoreCheck = {
  cfg: typeof Config
  dbShell: typeof DEFAULT_BASH_SHELL
  dbArgs: typeof DEFAULT_BASH_ARGS
  dpArgs: typeof DEFAULT_PWSH_ARGS
  resolveConfig: typeof resolveConfig
  validateConfig: typeof validateConfig
  resolved: ResolvedConfig
  dialect: ShellDialect
  pfx: typeof PROMPT_MARKER_PREFIX
  prompt: typeof CONTROLLED_PROMPT
  sanitizer: typeof TerminalSanitizer
  norm: typeof normalizeTerminalText
  chunk: SanitizedChunk
}
