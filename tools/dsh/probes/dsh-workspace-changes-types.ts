// Type probe for PLAN-185 (`@deepseek-ai/dsh-workspace-changes` Slice 2/2).
import { apply, Config, inject, name, type WorkspaceChanges } from './rc/packages/deliverables/workspace-changes/src/index.ts'
import { TurnRecorder, type RecorderEnvironment } from './rc/packages/deliverables/workspace-changes/src/recorder.ts'

export type _PluginCheck = {
  name: typeof name
  inject: typeof inject
  config: typeof Config
  apply: typeof apply
  service: WorkspaceChanges
  recorder: TurnRecorder
  env: RecorderEnvironment
}
