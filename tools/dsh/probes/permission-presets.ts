import { Context } from '@deepseek-ai/cordis'
import { Session, SessionId } from '@deepseek-ai/dsh-session'
import { SessionProjectionRegistry } from '@deepseek-ai/dsh-session-projection'
import ApprovalService from '@deepseek-ai/dsh-user-approval'
import CommandRuntime from '@deepseek-ai/dsh-commands'
import PermissionPresetService, {
  AUTO_PRESET,
  CUSTOM_PRESET,
  type PermissionCatalog,
  type PresetOption,
} from '@deepseek-ai/dsh-permission-presets'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeSession(id: string): Session {
  return Session.create(SessionId(id))
}

async function makeHost(opts?: {
  sandboxMode?: string | undefined
  approvalPolicy?: 'ask' | 'never'
  withCommands?: boolean
  config?: Record<string, unknown>
  warnings?: string[]
}): Promise<Context> {
  const ctx = new Context()
  const warnings = opts?.warnings
  const sessionsMap = new Map<string, Session>()
  ctx.provide('sessions', {
    get: (id: string) => sessionsMap.get(id),
    list: () => [...sessionsMap.values()],
  })
  const agentsList: { session: Session }[] = []
  ctx.provide('agents', {
    list: () => agentsList,
  })
  ctx.provide('shell', {
    sandboxMode: opts && 'sandboxMode' in opts ? opts.sandboxMode : 'workspace-write',
  })
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(ApprovalService, { policy: opts?.approvalPolicy ?? 'ask' })
  if (opts?.withCommands) {
    await ctx.plugin(CommandRuntime)
  }
  await ctx.plugin(PermissionPresetService, opts?.config ?? {})
  if (warnings) {
    const origLogger = ctx.logger as unknown as { warn: (msg: unknown) => void }
    origLogger.warn = (msg: unknown) => { warnings.push(String(msg)) }
  }
  return ctx
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_catalog_names_and_options'
  const ctx = await makeHost()
  const svc = ctx.permissionPresets
  const cat: PermissionCatalog = svc.catalog()
  const customOpt: PresetOption = svc.optionOf(CUSTOM_PRESET)
  emit(id, 1, 'initial_catalog', {
    names: [...svc.names],
    default_preset: svc.defaultPreset,
    option_values: cat.options.map((o) => o.value),
    default_option_values: cat.defaultOptions.map((o) => o.value),
    custom_name: customOpt.name,
  })

  const disposeAuto = svc.registerAuto(() => {})
  let dupAuto = 'NONE'
  try {
    svc.registerAuto(() => {})
  } catch (err) {
    dupAuto = err instanceof Error ? err.message : String(err)
  }
  const namesWithAuto = [...svc.names]
  const catWithAuto = svc.catalog()
  await disposeAuto()
  emit(id, 2, 'auto_lifecycle', {
    names_with_auto: namesWithAuto,
    cat_defaults_with_auto: catWithAuto.defaultOptions.map((o) => o.value),
    dup_auto: dupAuto,
    names_after_dispose: [...svc.names],
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_derive_set_drift_and_auto'
  const ctx = await makeHost()
  const svc = ctx.permissionPresets
  const s = makeSession('s2')
  const initial = svc.current(s)
  svc.set(s, 'workspace-write')
  const countAfterNoop = s.snapshotEvents().length
  svc.set(s, 'danger-full-access')
  const afterDfa = svc.current(s)
  const evTypes1 = s.snapshotEvents().map((e) => e.type)
  emit(id, 1, 'set_and_noop', {
    initial,
    noop_events: countAfterNoop,
    after_dfa: afterDfa,
    ev_types: evTypes1,
  })

  s.append('sandbox/mode', { mode: 'read-only' })
  const drifted = svc.current(s)
  svc.set(s, 'workspace-write')
  const repaired = svc.current(s)
  const disposeAuto = svc.registerAuto(() => {})
  svc.set(s, AUTO_PRESET)
  const onAuto = svc.current(s)
  s.append('approval/policy', { policy: 'never' })
  const autoNever = svc.current(s)
  await disposeAuto()
  const afterAutoDrop = svc.current(s)
  emit(id, 2, 'drift_and_auto', {
    drifted,
    repaired,
    on_auto: onAuto,
    auto_never: autoNever,
    after_auto_drop: afterAutoDrop,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_validation_guards_and_reserved_names'
  const tryMount = async (opts: { sandboxMode?: string | undefined; config?: Record<string, unknown> }): Promise<string> => {
    try {
      await makeHost(opts)
      return 'OK'
    } catch (err) {
      return err instanceof Error ? err.message : String(err)
    }
  }
  const errCustom = await tryMount({
    config: { presets: { custom: { sandbox: 'workspace-write', approval: 'ask' } } },
  })
  const errAuto = await tryMount({
    config: { presets: { auto: { sandbox: 'danger-full-access', approval: 'ask' } } },
  })
  const errNoConfine = await tryMount({ sandboxMode: undefined })
  emit(id, 1, 'ctor_guards', {
    err_custom: errCustom,
    err_auto: errAuto,
    err_no_confine: errNoConfine,
  })

  const ctx = await makeHost()
  let unknownResolve = 'NONE'
  try {
    ctx.permissionPresets.resolve('yolo')
  } catch (err) {
    unknownResolve = err instanceof Error ? err.message : String(err)
  }
  const customErr = await tryMount({
    sandboxMode: 'read-only',
    config: {
      presets: {
        ww: { sandbox: 'workspace-write', approval: 'ask' },
      },
    },
  })
  emit(id, 2, 'resolve_and_default_guard', {
    unknown_resolve: unknownResolve,
    unmatched_default: customErr,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_command_projection_and_listener_isolation'
  const warnings: string[] = []
  const ctx = await makeHost({ withCommands: true, warnings })
  const s = makeSession('s4')
  const agent = { session: s, id: 'a4' } as never
  const snap1 = ctx.sessionProjections.snapshot(s).values.permissions

  ctx.on('permission-presets/catalog-changed', () => { throw new Error('sync boom') })
  ctx.on('permission-presets/catalog-changed', () => 'ok')
  const disposeAuto = ctx.permissionPresets.registerAuto(() => {})
  const listed = await ctx.commands.execute(agent, '/permission', [], new AbortController().signal)
  const bad = await ctx.commands.execute(agent, '/permission nope', [], new AbortController().signal)
  const switched = await ctx.commands.execute(agent, '/permission auto', [], new AbortController().signal)
  const snap2 = ctx.sessionProjections.snapshot(s).values.permissions
  await disposeAuto()
  emit(id, 1, 'projection_and_cmd', {
    snap1: snap1?.currentValue ?? null,
    snap2: snap2?.currentValue ?? null,
    listed_kind: listed?.result.kind ?? null,
    listed_text: listed?.result.text ?? null,
    bad_kind: bad?.result.kind ?? null,
    bad_text: bad?.result.text ?? null,
    switched_text: switched?.result.text ?? null,
  })
  emit(id, 2, 'listener_isolation', {
    warning_count: warnings.length,
    first_warning: warnings[0] ?? null,
  })
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
