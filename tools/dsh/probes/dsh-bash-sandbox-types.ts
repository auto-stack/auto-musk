// Type probe for PLAN-186 (`@deepseek-ai/dsh-bash-sandbox`).
import { SandboxBashExecutor, type Config } from './rc/packages/shell/bash-sandbox/src/index.ts'
import { classifyDenial, classifyRunnerFailure, isRunnerSpawnFailure, matchesSignature } from './rc/packages/shell/bash-sandbox/src/helpers.ts'

export type _BashSandboxCheck = {
  cls: typeof SandboxBashExecutor
  cfg: Config
  cd: typeof classifyDenial
  crf: typeof classifyRunnerFailure
  rsf: typeof isRunnerSpawnFailure
  ms: typeof matchesSignature
}
