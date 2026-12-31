// Type probe for PLAN-255 (`@deepseek-ai/dsh-agent-instructions`).
import type { Config, InstructionFile, LoadedInstructionFile, RenderedAgentInstructions, TruncatedInstruction } from './rc/packages/context/agent-instructions/src/index.ts'
import { apply, Config as ConfigSchema, name, renderAgentInstructions } from './rc/packages/context/agent-instructions/src/index.ts'

export const _cfgCheck: Config = { maxBytes: 1024 }
export const _fileCheck: InstructionFile = { absolutePath: '/a', displayPath: 'a' }
export const _loadedCheck: LoadedInstructionFile = { absolutePath: '/a', displayPath: 'a', content: 'x' }
export const _truncCheck: TruncatedInstruction = { displayPath: 'a', originalBytes: 10, includedBytes: 5 }
export const _renderedCheck: RenderedAgentInstructions = renderAgentInstructions([_loadedCheck], { maxBytes: 1024 })
export const _nameCheck: string = name
export const _applyCheck = apply
export const _schemaCheck = ConfigSchema
