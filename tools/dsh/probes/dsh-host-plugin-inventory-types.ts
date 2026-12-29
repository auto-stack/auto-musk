// Static type probe for PLAN-174 (`@deepseek-ai/dsh-host-plugin-inventory`).
import type { Context } from '@deepseek-ai/cordis'
import type {
  AgentPresetPluginGroup,
  AgentPresetPluginRow,
  PluginEntryId,
  PluginFiberPhase,
  PluginInventoryEntry,
  PluginInventorySnapshot,
  PresetPluginEnablement,
} from './rc/packages/host/plugin-inventory/src/types.ts'
import PluginInventoryGateway, {
  pluginEntryId,
  readPluginInventory,
} from './rc/packages/host/plugin-inventory/src/index.ts'

export function checkTypes(ctx: Context) {
  const id: PluginEntryId = pluginEntryId('e1')
  const phase: PluginFiberPhase = 'active'
  const enablement: PresetPluginEnablement = 'conditional'
  const entry: PluginInventoryEntry = { entryId: id, moduleName: 'm', enabled: true, fiberPhase: phase }
  const row: AgentPresetPluginRow = { entryId: null, moduleName: 'm', enabled: enablement, fiberPhase: null }
  const grp: AgentPresetPluginGroup = { id: 'p', isDefault: true, rows: [row] }
  const snap: PluginInventorySnapshot = { entries: [entry], agentPresets: [grp] }
  const gw = new PluginInventoryGateway(ctx)
  return { snap, gw, readPluginInventory }
}
