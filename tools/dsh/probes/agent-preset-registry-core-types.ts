import type { EntryTree } from '@deepseek-ai/cordis-plugin-loader'
import type { AgentPreset, Config } from './rc/packages/preset/agent-preset-registry/src/preset.ts'
import { entryListProblem, type PresetDefinition } from './rc/packages/preset/agent-preset-registry/src/definition.ts'
import { agentPresetProjectionDefinition } from './rc/packages/preset/agent-preset-registry/src/session.ts'
import type {
  AgentPresetDocument,
  AgentPresetRoster,
  AgentPresetRow,
} from './rc/packages/preset/agent-preset-registry/src/types.ts'
import {
  isBuiltInPreset,
  presetDisplayText,
  type BuiltInPresetCopyKey,
  type PresetDisplaySource,
  type PresetDisplayText,
} from './rc/packages/preset/agent-preset-registry/src/display.ts'
import {
  activeCompositionModules,
  definitionComposition,
  mountedCompositionRows,
  type AgentPresetComposition,
  type AgentPresetCompositionRow,
  type AgentPresetInspection,
  type CompositionRowEnablement,
  type DisabledExpressionEvaluator,
} from './rc/packages/preset/agent-preset-registry/src/composition-inventory.ts'

export type ProbePreset = AgentPreset
export type ProbeConfig = Config
export type ProbeDef = PresetDefinition
export type ProbeRow = AgentPresetRow
export type ProbeRoster = AgentPresetRoster
export type ProbeDoc = AgentPresetDocument
export type ProbeCopyKey = BuiltInPresetCopyKey
export type ProbeDisplaySource = PresetDisplaySource
export type ProbeDisplayText = PresetDisplayText
export type ProbeEnablement = CompositionRowEnablement
export type ProbeEvaluator = DisabledExpressionEvaluator
export type ProbeCompRow = AgentPresetCompositionRow
export type ProbeComp = AgentPresetComposition
export type ProbeInspection = AgentPresetInspection

export function typeCheck(tree: EntryTree): void {
  void entryListProblem([])
  void agentPresetProjectionDefinition.key
  void isBuiltInPreset({ id: 'standard' })
  void presetDisplayText({ id: 'standard' }, k => k)
  void activeCompositionModules(tree)
  void definitionComposition([], () => false)
  void mountedCompositionRows(tree)
}
