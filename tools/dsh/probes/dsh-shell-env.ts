import { Context } from './rc/vendor/cordis/src/index.ts'
import { ToolCallId } from './rc/packages/llm/llm/src/index.ts'
import * as ShellEnvPlugin from './rc/packages/shell/shell-env/src/index.ts'
import { ShellEnvError, ShellEnvRegistry } from './rc/packages/shell/shell-env/src/index.ts'

const signal = new AbortController().signal

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function execution(sessionId?: string): any {
  return {
    signal,
    token: Symbol('bash-env-test'),
    callId: ToolCallId('bash-env-call'),
    rootCallId: ToolCallId('bash-env-call'),
    name: 'bash',
    arguments: { command: 'true' },
    ...(sessionId === undefined ? {} : {
      agent: { session: { header: { version: 1, id: sessionId, createdAt: 0, isSeeded: false } } },
    }),
  }
}

function captureErr(fn: () => unknown): { msg: string; name: string; code: string } {
  try {
    fn()
    return { msg: '', name: '', code: '' }
  } catch (e: unknown) {
    if (e instanceof ShellEnvError) return { msg: e.message, name: e.name, code: e.code }
    if (e instanceof Error) return { msg: e.message, name: e.name, code: '' }
    return { msg: String(e), name: '', code: '' }
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_builtins_session_profile_and_sea'
  const ctx = new Context() as any
  ctx.provide('profileContext', {
    name: 'web', dir: '/profiles/web', patchPath: '/profiles/web/cordis.patch.yml', installAnchor: '/dsh/package.json',
    cwd: '/work', home: '/home', startedBundles: [], overlays: [], telemetryDisabledEnv: undefined,
  })
  const registry = new ShellEnvRegistry(ctx, { dshHome: './test-dsh-home' })
  const snap0 = registry.collect(execution())
  const snap1 = registry.collect(execution('session-a'))
  emit(id, 1, 'builtins_profile_and_session', {
    has_dsh_home: typeof snap0.DSH_HOME === 'string' && snap0.DSH_HOME.length > 0,
    dsh_home_suffix: String(snap0.DSH_HOME).replace(/\\/g, '/').endsWith('/test-dsh-home'),
    shell: snap0.DSH_SHELL,
    has_node_exec: 'DSH_NODE_EXECUTABLE' in snap0,
    profile: snap0.DSH_PROFILE,
    profile_dir: snap0.DSH_PROFILE_DIR,
    install_dir: snap0.DSH_INSTALL_DIR,
    has_session_without_agent: 'DSH_SESSION_ID' in snap0,
    session_with_agent: snap1.DSH_SESSION_ID,
    is_frozen: Object.isFrozen(snap0),
    keys_sorted: Object.keys(snap1),
  })

  const orig = process.getBuiltinModule
  try {
    process.getBuiltinModule = (() => ({ isSea: () => true })) as typeof process.getBuiltinModule
    const snapSea = registry.collect(execution())
    emit(id, 2, 'sea_omits_node_executable', {
      has_node_exec: 'DSH_NODE_EXECUTABLE' in snapSea,
      shell: snapSea.DSH_SHELL,
    })
  } finally {
    process.getBuiltinModule = orig
  }
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_contributors_ordering_and_list'
  const ctx = new Context()
  const registry = new ShellEnvRegistry(ctx, { dshHome: './test-dsh-home' })
  registry.register({
    name: 'optional-session-fact',
    variables: { DSH_SESSION_OPTIONAL: { description: 'Optional session-scoped test fact.' } },
    resolve: (exec: any) => exec.agent === undefined ? {} : { DSH_SESSION_OPTIONAL: exec.agent.session.header.id },
  })
  registry.register({
    name: 'always-available-fact',
    variables: { DSH_ALWAYS_AVAILABLE: { description: 'Always-available test fact.' } },
    resolve: () => ({ DSH_ALWAYS_AVAILABLE: 'yes' }),
  })
  const s0 = registry.collect(execution())
  const s1 = registry.collect(execution('session-b'))
  emit(id, 1, 'collect_optional_and_always', {
    has_opt_no_agent: 'DSH_SESSION_OPTIONAL' in s0,
    always: s0.DSH_ALWAYS_AVAILABLE,
    opt_with_agent: s1.DSH_SESSION_OPTIONAL,
  })
  emit(id, 2, 'list_sorted_by_key', {
    entries: registry.list(),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_registration_and_runtime_validation'
  const registry = new ShellEnvRegistry(new Context(), { dshHome: './test-dsh-home' })
  registry.register({
    name: 'first',
    variables: { DSH_SHARED: { description: 'First owner.' } },
    resolve: () => ({ DSH_SHARED: 'first' }),
  })
  const blankName = captureErr(() => registry.register({ name: ' ', variables: { DSH_A: { description: 'A' } } as any, resolve: () => ({}) }))
  const dupName = captureErr(() => registry.register({ name: 'first', variables: { DSH_B: { description: 'B' } } as any, resolve: () => ({}) }))
  const badKey = captureErr(() => registry.register({ name: 'bad-k', variables: { dsh_invalid: { description: 'Bad' } } as any, resolve: () => ({}) }))
  const resKey = captureErr(() => registry.register({ name: 'res-k', variables: { DSH_HOME: { description: 'Res' } } as any, resolve: () => ({}) }))
  const blankDesc = captureErr(() => registry.register({ name: 'no-d', variables: { DSH_C: { description: ' ' } } as any, resolve: () => ({}) }))
  const dupOwner = captureErr(() => registry.register({ name: 'second', variables: { DSH_SHARED: { description: 'Dup' } } as any, resolve: () => ({}) }))
  emit(id, 1, 'registration_rejections', {
    blank_name: blankName.msg.includes('name must be non-empty'),
    dup_name: dupName.msg.includes('already registered'),
    bad_key: badKey.msg.includes('invalid key'),
    reserved_key: resKey.msg.includes('reserved key'),
    blank_desc: blankDesc.msg.includes('must describe'),
    dup_owner: dupOwner.msg.includes('DSH_SHARED') && dupOwner.msg.includes('first') && dupOwner.msg.includes('second'),
  })

  const reg2 = new ShellEnvRegistry(new Context(), { dshHome: './test-dsh-home' })
  reg2.register({
    name: 'drifted',
    variables: { DSH_DECLARED: { description: 'Declared.' } },
    resolve: () => ({ DSH_UNDECLARED: 'bad' }) as any,
  })
  const und = captureErr(() => reg2.collect(execution()))
  const reg3 = new ShellEnvRegistry(new Context(), { dshHome: './test-dsh-home' })
  reg3.register({
    name: 'wrong-type',
    variables: { DSH_STR: { description: 'Str.' } },
    resolve: () => ({ DSH_STR: 42 }) as any,
  })
  const nst = captureErr(() => reg3.collect(execution()))
  emit(id, 2, 'collect_runtime_errors', {
    und_name: und.name,
    und_code: und.code,
    und_mentions: und.msg.includes('drifted') && und.msg.includes('DSH_UNDECLARED'),
    nst_name: nst.name,
    nst_code: nst.code,
    nst_mentions: nst.msg.includes('wrong-type') && nst.msg.includes('DSH_STR'),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_disposal_and_plugin_apply'
  const ctx = new Context()
  const registry = new ShellEnvRegistry(ctx, { dshHome: './test-dsh-home' })
  const dispose = registry.register({
    name: 'explicit',
    variables: { DSH_EXPLICIT: { description: 'Explicit.' } },
    resolve: () => ({ DSH_EXPLICIT: 'present' }),
  })
  const beforeExp = registry.collect(execution()).DSH_EXPLICIT ?? null
  dispose()
  const afterExp = 'DSH_EXPLICIT' in registry.collect(execution())
  emit(id, 1, 'explicit_disposer', {
    before: beforeExp,
    present_after: afterExp,
  })

  const fiber = await ctx.plugin({
    inject: ['shellEnv'],
    apply(inner: Context) {
      inner.shellEnv.register({
        name: 'temp',
        variables: { DSH_TEMP: { description: 'Temp.' } },
        resolve: () => ({ DSH_TEMP: 'yes' }),
      })
    },
  })
  const beforeUnload = registry.collect(execution()).DSH_TEMP ?? null
  await fiber.dispose()
  const afterUnload = 'DSH_TEMP' in registry.collect(execution())

  const ctx2 = new Context()
  await ctx2.plugin(ShellEnvPlugin)
  emit(id, 2, 'child_unload_and_plugin_apply', {
    before_unload: beforeUnload,
    present_after_unload: afterUnload,
    plugin_installed: ctx2.shellEnv instanceof ShellEnvRegistry,
    plugin_list_len: ctx2.shellEnv.list().length,
  })
  await ctx.fiber.dispose()
  await ctx2.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

void main()
