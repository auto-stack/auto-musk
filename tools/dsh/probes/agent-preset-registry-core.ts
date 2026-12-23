import { FiberState } from '@deepseek-ai/cordis'
import { evaluate } from '@deepseek-ai/cordis-plugin-loader'
import { SESSION_FORMAT_VERSION, SessionId, SessionSeq } from '@deepseek-ai/dsh-session'
import { entryListProblem } from './rc/packages/preset/agent-preset-registry/src/definition.ts'
import {
  isBuiltInPreset,
  presetDisplayText,
  type BuiltInPresetCopyKey,
} from './rc/packages/preset/agent-preset-registry/src/display.ts'
import { agentPresetProjectionDefinition } from './rc/packages/preset/agent-preset-registry/src/session.ts'
import {
  activeCompositionModules,
  definitionComposition,
  mountedCompositionRows,
} from './rc/packages/preset/agent-preset-registry/src/composition-inventory.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function case1(): void {
  const id = 'case_1_v01_entry_list_validation'
  emit(id, 1, 'valid_and_root_errors', {
    valid_flat: entryListProblem([{ name: 'a' }, { name: 'b', id: 'b1' }]) ?? null,
    valid_nested: entryListProblem([{ name: 'g', group: true, config: [{ name: 'c' }] }]) ?? null,
    root_non_array: entryListProblem('bad') ?? null,
    root_null: entryListProblem(null) ?? null,
    empty_ok: entryListProblem([]) ?? null,
  })
  emit(id, 2, 'row_and_group_errors', {
    non_obj: entryListProblem([42]) ?? null,
    arr_row: entryListProblem([[]]) ?? null,
    missing_name: entryListProblem([{}]) ?? null,
    empty_name: entryListProblem([{ name: '' }]) ?? null,
    group_no_cfg: entryListProblem([{ name: 'g', group: true }]) ?? null,
    nested_missing: entryListProblem([{ name: 'g', group: true, config: [{ name: 'ok' }, {}] }]) ?? null,
    group_false_ok: entryListProblem([{ name: 'g', group: false }]) ?? null,
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_v02_display_resolution'
  const t = (key: BuiltInPresetCopyKey): string => `t:${key}`
  emit(id, 1, 'builtin_presets', {
    bi_std: isBuiltInPreset({ id: 'standard' }),
    bi_ptc: isBuiltInPreset({ id: 'ptc' }),
    bi_min: isBuiltInPreset({ id: 'minimal' }),
    bi_cor: isBuiltInPreset({ id: 'cordis' }),
    bi_named: isBuiltInPreset({ id: 'standard', name: 'Custom' }),
    bi_unknown: isBuiltInPreset({ id: 'future' }),
    std: presetDisplayText({ id: 'standard' }, t),
    ptc: presetDisplayText({ id: 'ptc' }, t),
    min: presetDisplayText({ id: 'minimal' }, t),
    cor: presetDisplayText({ id: 'cordis' }, t),
  })
  const bare = presetDisplayText({ id: 'future' }, t)
  const custom = presetDisplayText({ id: 'mine', name: '我的模式', description: '自述' }, t)
  const namedStd = presetDisplayText({ id: 'standard', name: 'Own' }, t)
  emit(id, 2, 'custom_and_fallback', {
    custom,
    named_std: namedStd,
    named_std_has_desc: 'description' in namedStd,
    bare,
    bare_has_desc: 'description' in bare,
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_v03_session_projection'
  const def = agentPresetProjectionDefinition
  const hdrWith = {
    version: SESSION_FORMAT_VERSION,
    id: SessionId('s1'),
    createdAt: 1,
    isSeeded: false,
    delegationDepth: 0,
    agentPreset: 'standard',
  }
  const hdrWithout = {
    version: SESSION_FORMAT_VERSION,
    id: SessionId('s2'),
    createdAt: 1,
    isSeeded: false,
    delegationDepth: 0,
  }
  emit(id, 1, 'init_and_meta', {
    key: def.key,
    state_version: def.stateVersion,
    init_with: def.init(hdrWith),
    init_without: def.init(hdrWithout),
  })

  let state = def.init(hdrWith)
  state = def.apply(state, {
    type: 'agent-preset/selected',
    seq: SessionSeq(0),
    time: 0,
    data: { agentPreset: 'minimal' },
  })
  state = def.apply(state, {
    type: 'turn/end',
    seq: SessionSeq(1),
    time: 1,
    data: { turn: 1, reason: { kind: 'completed' } },
  })
  state = def.apply(state, {
    type: 'agent-preset/selected',
    seq: SessionSeq(2),
    time: 2,
    data: { agentPreset: 'cordis' },
  })
  let badThrew = false
  try {
    def.stateSchema.parse(123)
  } catch {
    badThrew = true
  }
  emit(id, 2, 'apply_view_and_schema', {
    view: def.wire.view(state),
    parse_str: def.stateSchema.parse('cordis'),
    parse_null: def.stateSchema.parse(null),
    safe_ok: def.stateSchema.safeParse('ptc').success,
    safe_null: def.stateSchema.safeParse(null).success,
    safe_bad: def.stateSchema.safeParse(123).success,
    bad_threw: badThrew,
  })
  console.log(`CASE_PASS|${id}`)
}

function case4(): void {
  const id = 'case_4_v04_composition_inventory'
  const js = (code: string) => ({ __jsExpr: code })
  const read = definitionComposition([
    { name: 'enabled', id: 'enabled-id' },
    { name: 'off', disabled: true },
    { name: 'on', disabled: js('false') },
    { name: 'conditional', disabled: js('unknownVariable') },
    {
      name: 'group',
      group: true,
      disabled: js('unknownVariable'),
      config: [
        { name: 'child' },
        { name: 'disabled-child', disabled: true },
      ],
    },
    { name: 'off-group', group: true, disabled: true, config: [{ name: 'buried' }] },
  ], expression => evaluate({}, expression))
  const broken = definitionComposition([{ group: true }], () => false)
  emit(id, 1, 'definition_composition', {
    read,
    has_broken: 'broken' in broken,
  })

  const hostTree: Record<string, unknown> = {
    ctx: { baseUrl: 'file:///host/', fiber: { entry: { id: 'p1' } } },
  }
  const subTree: Record<string, unknown> = {
    ctx: { baseUrl: 'file:///sub/' },
  }
  const noUrlTree: Record<string, unknown> = {
    ctx: {},
  }
  const mockEntries = [
    {
      id: 'p1:alpha',
      disabled: false,
      options: { name: 'mod-alpha', group: false },
      fiber: { state: FiberState.ACTIVE },
      parent: { tree: hostTree },
    },
    {
      id: 'p1:grp',
      disabled: false,
      options: { name: 'mod-grp', group: true },
      fiber: { state: FiberState.ACTIVE },
      parent: { tree: hostTree },
    },
    {
      id: 'p1:off',
      disabled: true,
      options: { name: 'mod-off', disabled: js('flag') },
      fiber: { state: FiberState.ACTIVE },
      parent: { tree: hostTree },
    },
    {
      id: 'p1:sub',
      disabled: false,
      options: { name: 'mod-sub' },
      fiber: { state: FiberState.ACTIVE },
      parent: { tree: subTree },
    },
    {
      id: 'p1:pending',
      disabled: false,
      options: { name: 'mod-pending' },
      fiber: { state: FiberState.PENDING },
      parent: { tree: noUrlTree },
    },
    {
      id: 'p1:nofib',
      disabled: false,
      options: { name: 'mod-nofib' },
      parent: { tree: noUrlTree },
    },
  ]
  hostTree.entries = () => mockEntries
  const active = activeCompositionModules(hostTree as never)
  const mounted = mountedCompositionRows(hostTree as never)
  emit(id, 2, 'active_and_mounted_rows', {
    active,
    mounted,
  })
  console.log(`CASE_PASS|${id}`)
}

function main(): void {
  case1()
  case2()
  case3()
  case4()
  console.log('ALL_SPEC_PASS|4')
}

main()
