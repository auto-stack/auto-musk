import AgentPreset, { type Config } from './rc/packages/preset/agent-preset/src/index.ts'

export const _ctor = AgentPreset
export const _inject: readonly string[] = AgentPreset.inject
export const _cfg = AgentPreset.Config
export type _Config = Config
