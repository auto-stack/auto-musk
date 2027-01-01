// Type-only verification probe for PLAN-268 (`@deepseek-ai/dsh-tool-goal`).
import { name, inject, Config, apply } from './rc/packages/goal/tool-goal/src/index.ts'
import { goalToolExecution, requireDirectHuman, completionAuthority } from './rc/packages/goal/tool-goal/src/authority.ts'
import { renderWrapupContext } from './rc/packages/goal/tool-goal/src/wrapup.ts'

export { name, inject, Config, apply, goalToolExecution, requireDirectHuman, completionAuthority, renderWrapupContext }
