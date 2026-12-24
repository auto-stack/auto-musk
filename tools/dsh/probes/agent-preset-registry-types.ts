import type { Context } from '@deepseek-ai/cordis'
import type { EntryTree } from '@deepseek-ai/cordis-plugin-loader'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Session } from '@deepseek-ai/dsh-session'
import AgentPresetRegistryDefault, {
  AgentPresetRegistry,
  agentPresetProjectionDefinition,
  auditRows,
  entryListProblem,
  leakedServices,
  type AgentPreset,
  type AgentPresetInspection,
  type Config,
  type PresetDefinition,
  type PresetMount,
  type RowAudit,
} from './rc/packages/preset/agent-preset-registry/src/index.ts'
import {
  mountPreset,
  serviceForMount,
} from './rc/packages/preset/agent-preset-registry/src/mount.ts'

export type AssertSame = typeof AgentPresetRegistry extends typeof AgentPresetRegistryDefault ? true : never
export const _same: AssertSame = true
export type CheckTypes = {
  preset: AgentPreset
  config: Config
  def: PresetDefinition
  mount: PresetMount
  audit: RowAudit
  inspection: AgentPresetInspection
}
export function checkSignatures(
  ctx: Context,
  reg: AgentPresetRegistry,
  agent: Agent,
  session: Session,
  tree: EntryTree,
  mount: PresetMount,
): void {
  const _proj = agentPresetProjectionDefinition
  const _prob: string | undefined = entryListProblem([])
  const _id: string = reg.defaultId
  const _ps: string | null = reg.presetForSession(session)
  const _reg: Promise<() => Promise<void>> = reg.register({ id: 'x', plugins: [] })
  const _insp: AgentPresetInspection[] = reg.inspectCompositions(ctx)
  const _list: Promise<AgentPreset[]> = reg.list()
  const _rlist = reg.remoteExportList()
  const _res: Promise<AgentPreset> = reg.resolve('x')
  const _doc = reg.readDocument('x')
  const _mnt: Promise<AgentPreset> = reg.mount(ctx, 'x')
  const _cf: string | undefined = reg.composeFrom(ctx, ctx)
  const _cp: string | undefined = reg.composedPreset(ctx)
  const _rec: Promise<AgentPreset> = reg.recompose(ctx, 'x')
  const _sel: Promise<string> = reg.select(agent, 'x')
  const _acq = reg.acquireScope('x')
  const _inv = reg.compositionInventory()
  const _aud: Promise<RowAudit> = auditRows(tree)
  const _lk: string[] = leakedServices(ctx, ctx.fiber)
  const _mp: Promise<PresetMount> = mountPreset(ctx, 'x', [])
  const _sfm = serviceForMount(ctx, mount, 'loader')
  void [_proj, _prob, _id, _ps, _reg, _insp, _list, _rlist, _res, _doc, _mnt, _cf, _cp, _rec, _sel, _acq, _inv, _aud, _lk, _mp, _sfm]
}
