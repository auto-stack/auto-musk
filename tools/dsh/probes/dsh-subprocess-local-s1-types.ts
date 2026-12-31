// Type probe for PLAN-256 (`@deepseek-ai/dsh-subprocess-local` Slice 1/2).
import type { LinuxScopeDecision, LinuxScopeObservations } from './rc/packages/subprocess/subprocess-local/src/linux-scope-selector.ts'
import { LinuxScopeSelector } from './rc/packages/subprocess/subprocess-local/src/linux-scope-selector.ts'
import type { WindowsRunnerResult, WindowsStartRequest } from './rc/packages/subprocess/subprocess-local/src/runner-protocol.ts'
import { parseWindowsRunnerResult, parseWindowsStartRequest } from './rc/packages/subprocess/subprocess-local/src/runner-protocol.ts'
import type { ProcessEntry, WindowsProcessInspectorInternals } from './rc/packages/subprocess/subprocess-local/src/windows-inspector.ts'
import { createWindowsProcessInspector, windowsProcessTree } from './rc/packages/subprocess/subprocess-local/src/windows-inspector.ts'

export const _obs: LinuxScopeObservations = {
  probe: () => undefined,
  managerListener: () => undefined,
  confirmManager: () => false,
  launcherIdentity: () => undefined,
}
export const _dec: LinuxScopeDecision = new LinuxScopeSelector(_obs).select()
export const _start: WindowsStartRequest = parseWindowsStartRequest({ type: 'start', cwd: '/', env: {} })
export const _res: WindowsRunnerResult = parseWindowsRunnerResult({ type: 'target-exit', exitCode: 0 })
export const _entries: ProcessEntry[] = [{ pid: 1, parentPid: 0 }]
export const _tree = windowsProcessTree(_entries, 1, () => 't1')
export const _int: WindowsProcessInspectorInternals = {
  snapshot: () => _entries,
  processState: () => undefined,
  taskkill: () => {},
}
export const _insp = createWindowsProcessInspector(_int)
