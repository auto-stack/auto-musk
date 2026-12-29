// Static type probe for PLAN-168 (`@deepseek-ai/dsh-pwsh-sandbox`).
import SandboxPwshExecutor, { type Config } from '@deepseek-ai/dsh-pwsh-sandbox'
import type { SandboxMode } from '@deepseek-ai/dsh-sandbox'
import type { Context } from '@deepseek-ai/cordis'

export function checkTypes(ctx: Context, cfg: Config) {
  const exec = new SandboxPwshExecutor(ctx, cfg)
  const mode: SandboxMode = exec.sandboxMode
  const inject: string[] = SandboxPwshExecutor.inject
  return { exec, mode, inject }
}
