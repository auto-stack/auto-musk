import PermissionPresetService, {
  AUTO_PRESET,
  CUSTOM_PRESET,
  type Config,
  type KnobState,
  type PermissionCatalog,
  type PermissionSelection,
  type PermissionSettings,
  type PresetOption,
  type PresetSpec,
} from '@deepseek-ai/dsh-permission-presets'

const c: string = CUSTOM_PRESET
const a: string = AUTO_PRESET
const opt: PresetOption = { value: 'ww', name: 'Workspace' }
const cat: PermissionCatalog = { options: [opt], defaultOptions: [opt], defaultPreset: 'ww' }
const sel: PermissionSelection = { currentValue: 'ww' }
const ks: KnobState = { preset: null, sandbox: null, approval: null }
const ps: PermissionSettings = { defaultPreset: 'ww' }
const spec: PresetSpec = { sandbox: 'workspace-write', approval: 'ask' }
type CheckCfg = Config
type CheckSvc = PermissionPresetService
void c; void a; void cat; void sel; void ks; void ps; void spec
const _unused: [CheckCfg | null, CheckSvc | null] = [null, null]
void _unused

// @ts-expect-error invalid sandbox mode
const badSpec: PresetSpec = { sandbox: 'invalid', approval: 'ask' }
void badSpec
// @ts-expect-error currentValue must be string
const badSel: PermissionSelection = { currentValue: 123 }
void badSel
// @ts-expect-error defaultPreset must be string
const badSettings: PermissionSettings = { defaultPreset: false }
void badSettings
