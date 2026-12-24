import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import type {
  InvocationDescriptor,
  TypertContext,
  TypertLookup,
  TypertRegistryChange,
  TypertResource,
  TypertResourceDeclaration,
  TypertResourceKind,
} from '@deepseek-ai/dsh-typert-protocol'
import TypertRegistry, {
  typertEndpoint,
  typertKey,
  typertPackageKey,
  type TypertContribution,
} from './rc/packages/typert/registry/src/index.ts'
import {
  apply as applyClientRegistry,
  inject as clientRegistryInject,
} from './rc/packages/typert/registry/src/client/index.ts'

const _req = createRequire(
  path.join(path.dirname(fileURLToPath(import.meta.url)), 'rc', 'packages', 'typert', 'registry', 'package.json'),
)
const { z } = _req('zod') as {
  z: {
    object: (shape: Record<string, unknown>) => unknown
    string: () => unknown
    number: () => unknown
    never: () => unknown
  }
}

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface TypertLookupMap {
    probeFixture: TypertLookup<{ readonly id: string }, string>
  }
  interface TypertContextMap {
    probeCtx: TypertContext<string>
  }
  interface TypertResourceMap {
    probeRes: TypertResource<string>
  }
}

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function throwsMsg(fn: () => unknown, substr: string): boolean {
  try {
    fn()
    return false
  } catch (err) {
    return err instanceof Error && err.message.includes(substr)
  }
}

function baseContribution(schema: unknown, invocations: readonly InvocationDescriptor[] = []): TypertContribution {
  return {
    package: '@deepseek-ai/dsh-tools',
    face: 'host',
    schemas: [{ name: 'ToolInput', create: () => schema as never }],
    invocations,
    model: {
      services: [{
        key: 'tools',
        exportName: 'ToolRuntime',
        summary: 'Tool registry.',
        tags: [],
        members: [],
        types: [],
      }],
      events: [],
      objects: [],
    },
  }
}

function mkInv(id = '@fixture/remote#goals/create', method = 'create'): InvocationDescriptor {
  return {
    id,
    service: 'goals',
    namespace: 'goals',
    method,
    invocation: { kind: 'direct' },
    parameters: [{
      name: 'request',
      wire: 'request',
      source: 'json',
      codec: { mode: 'src-json' },
    }],
    result: { mode: 'src-json' },
  }
}

async function makeCtx(): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(TypertRegistry)
  return ctx
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_schemas_packages_and_json_schema'
  const ctx = await makeCtx()
  try {
    const schema = z.object({ name: z.string() })
    let createCalls = 0
    const contrib: TypertContribution = {
      ...baseContribution(schema),
      schemas: [{ name: 'ToolInput', create: () => { createCalls++; return schema as never } }],
    }
    const dispose = ctx.typert.register(contrib)
    const dupFaceRejected = throwsMsg(() => ctx.typert.register(baseContribution(z.never())), 'package face')
    const dupBatchRejected = throwsMsg(() => ctx.typert.register({
      ...baseContribution(schema),
      package: '@fixture/dup',
      schemas: [
        { name: 'Same', create: () => z.string() as never },
        { name: 'Same', create: () => z.number() as never },
      ],
    }), 'already registered')
    const badPkgRejected = throwsMsg(() => ctx.typert.register({ ...baseContribution(schema), package: 'bad#pkg' }), 'invalid package name')
    const badFaceRejected = throwsMsg(() => ctx.typert.register({ ...baseContribution(schema), face: 'worker' as 'host' }), 'invalid face')
    emit(id, 1, 'register_and_query', {
      schema_key: typertKey('@deepseek-ai/dsh-tools', 'ToolInput'),
      package_key: typertPackageKey('@deepseek-ai/dsh-tools', 'host'),
      create_before_get: createCalls,
      list_host_len: ctx.typert.listPackages({ face: 'host' }).length,
      list_client_len: ctx.typert.listPackages({ face: 'client' }).length,
      dup_face_rejected: dupFaceRejected,
      dup_batch_rejected: dupBatchRejected,
      dup_batch_absent: ctx.typert.getPackage('@fixture/dup') === undefined,
      bad_pkg_rejected: badPkgRejected,
      bad_face_rejected: badFaceRejected,
    })

    const r1 = ctx.typert.resolve('@deepseek-ai/dsh-tools#ToolInput')
    const callsAfterFirst = createCalls
    const r2 = ctx.typert.resolve('@deepseek-ai/dsh-tools#ToolInput')
    const js1 = ctx.typert.toJSONSchema('@deepseek-ai/dsh-tools#ToolInput') as Record<string, unknown>
    const js2 = ctx.typert.toJSONSchema('@deepseek-ai/dsh-tools#ToolInput')
    const props = js1.properties as Record<string, { type?: string }>
    const missingSchema = throwsMsg(() => ctx.typert.resolve('@deepseek-ai/dsh-tools#Missing'), 'contributes no schema named "Missing"')
    const absentPkg = throwsMsg(() => ctx.typert.resolve('@fixture/absent#Value'), 'has no registered contribution')
    const badKey = throwsMsg(() => ctx.typert.resolve('invalid'), 'expected "<package>#<name>"')
    await dispose()
    emit(id, 2, 'lazy_resolve_and_json_schema', {
      resolved_name: r1.name,
      calls_after_first: callsAfterFirst,
      calls_after_second: createCalls,
      same_schema_ref: r1.schema === r2.schema,
      json_type: js1.type,
      prop_name_type: props.name?.type,
      fresh_instance: js1 !== js2,
      missing_schema_err: missingSchema,
      absent_pkg_err: absentPkg,
      bad_key_err: badKey,
      disposed_absent: ctx.typert.get('@deepseek-ai/dsh-tools#ToolInput') === undefined,
    })
  } finally {
    await ctx.fiber.dispose()
  }
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_local_and_remote_invocations'
  const ctx = await makeCtx()
  try {
    const desc = mkInv()
    const localChanges: string[] = []
    ctx.typert.local.subscribe(c => { localChanges.push(`${c.kind}:${c.key}`) })
    const seenBefore = ctx.typert.local.hasSeen('goals/create')
    const disposeLocal = ctx.typert.register(baseContribution(z.string(), [desc]))
    const dupEndpoint = throwsMsg(() => ctx.typert.remotes.register({
      package: '@fixture/dup-ep',
      descriptors: [mkInv('@fixture/r#a'), mkInv('@fixture/r#b')],
    }), 'endpoint "goals/create" is already registered')
    const dupId = throwsMsg(() => ctx.typert.remotes.register({
      package: '@fixture/dup-id',
      descriptors: [mkInv('@fixture/remote#goals/create', 'create'), mkInv('@fixture/remote#goals/create', 'rename')],
    }), 'invocation id "@fixture/remote#goals/create" is already registered')
    const listLenWhile = ctx.typert.local.list().length
    await disposeLocal()
    emit(id, 1, 'local_atomic_and_has_seen', {
      endpoint: typertEndpoint(desc),
      seen_before: seenBefore,
      list_len_while: listLenWhile,
      dup_endpoint_err: dupEndpoint,
      dup_id_err: dupId,
      seen_after_dispose: ctx.typert.local.hasSeen('goals/create'),
      list_len_after: ctx.typert.local.list().length,
      local_changes: localChanges,
    })

    const badMethod = throwsMsg(() => ctx.typert.remotes.register({
      package: '@fixture/bad-m',
      descriptors: [mkInv('@fixture/bad#m', 'create#v2')],
    }), 'RPC endpoint segment characters')
    const badCancel = throwsMsg(() => ctx.typert.remotes.register({
      package: '@fixture/bad-c',
      descriptors: [{ ...mkInv('@fixture/bad#c'), cancellation: { parameter: 'abort' as 'signal' } }],
    }), 'cancellation parameter')
    const badMode = throwsMsg(() => ctx.typert.remotes.register({
      package: '@fixture/bad-mode',
      descriptors: [{ ...mkInv('@fixture/bad#mode'), mode: 'duplex' as 'stream' }],
    }), 'mode must be "stream"')
    const badScope = throwsMsg(() => ctx.typert.remotes.register({
      package: '@fixture/bad-scope',
      descriptors: [{
        ...mkInv('@fixture/bad#s'),
        invocation: { kind: 'context', context: 'probeFixture', wire: 'scopeId', codec: { mode: 'src-json' } },
        scope: { context: 'probeFixture', wire: 'agentId' },
      }],
    }), 'Context receiver cannot declare a direct scope projection')

    const warns: string[] = []
    ctx.logger.warn = ((msg: unknown) => { warns.push(String(msg)) }) as typeof ctx.logger.warn
    let observed = 0
    ctx.typert.remotes.subscribe(() => { throw new Error('observer failed') })
    ctx.typert.remotes.subscribe(() => { observed += 1 })
    const disposeRem = ctx.typert.remotes.register({ package: '@fixture/remote', descriptors: [desc] })
    const remWhile = ctx.typert.remotes.list().length
    await disposeRem()

    const childDesc = mkInv('@fixture/child#goals/child', 'child')
    const childFiber = ctx.plugin({
      inject: ['typert'],
      apply(child: Context) {
        child.typert.register(baseContribution(z.string(), [mkInv('@fixture/child-local#goals/l', 'l')]))
        child.typert.remotes.register({ package: '@fixture/child-rem', descriptors: [childDesc] })
      },
    })
    await childFiber
    const childActive = ctx.typert.local.get('goals/l') !== undefined && ctx.typert.remotes.get('goals/child') !== undefined
    await childFiber.dispose()
    const childWithdrawn = ctx.typert.local.get('goals/l') === undefined && ctx.typert.remotes.get('goals/child') === undefined

    emit(id, 2, 'remote_validation_and_observer_containment', {
      bad_method_err: badMethod,
      bad_cancel_err: badCancel,
      bad_mode_err: badMode,
      bad_scope_err: badScope,
      remote_len_while: remWhile,
      remote_len_after: ctx.typert.remotes.list().length,
      second_observer_called: observed,
      warn_has_observer_error: warns.some(w => w.includes('observer failed')),
      child_fiber_active: childActive,
      child_fiber_withdrawn: childWithdrawn,
    })
  } finally {
    await ctx.fiber.dispose()
  }
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_lookup_and_context_providers'
  const ctx = await makeCtx()
  try {
    const fallback = { id: 'fallback' }
    const configured = { id: 'configured' }
    const disposeRes = ctx.typert.lookups.configure('probeFixture', async raw => raw === 'configured' ? configured : undefined)
    const absentBefore = ctx.typert.lookups.get('probeFixture') === undefined
    const disposeProv = ctx.typert.lookups.register('probeFixture', {
      parameter: 'agent',
      wire: 'agentId',
      resource: 'probeRes',
      hostTypeSymbol: '@fixture/agent#Agent',
      wireTypeSymbol: '@fixture/session#SessionId',
      resolve: raw => raw === 'fallback' ? fallback : undefined,
    })
    const configuredVal = await ctx.typert.lookups.get('probeFixture')?.resolve('configured')
    const keptResource = ctx.typert.lookups.get('probeFixture')?.resource
    await disposeRes()
    const fallbackVal = ctx.typert.lookups.get('probeFixture')?.resolve('fallback')
    await disposeProv()
    const changedDeclErr = throwsMsg(() => ctx.typert.lookups.register('probeFixture', {
      parameter: 'session',
      wire: 'agentId',
      hostTypeSymbol: '@fixture/agent#Agent',
      wireTypeSymbol: '@fixture/session#SessionId',
      resolve: () => undefined,
    }), 'changed its wire declaration during this registry lifetime')
    emit(id, 1, 'lookup_provider_and_async_resolver', {
      absent_before_provider: absentBefore,
      configured_match: configuredVal === configured,
      kept_resource: keptResource,
      fallback_match: fallbackVal === fallback,
      defs_len: ctx.typert.lookups.definitions().length,
      keys_len_after: ctx.typert.lookups.keys().length,
      changed_decl_err: changedDeclErr,
    })

    const scopedFb = ctx.extend()
    const scopedCfg = ctx.extend()
    const ctxChanges: string[] = []
    ctx.typert.contexts.subscribe(c => { ctxChanges.push(`${c.kind}:${c.key}`) })
    const disposeHostCfg = ctx.typert.contexts.configureHost('probeCtx', async raw => raw === 'cfg' ? scopedCfg : undefined)
    const disposeHost = ctx.typert.contexts.registerHost('probeCtx', {
      wire: 'agentId',
      wireTypeSymbol: '@fixture/session#SessionId',
      resource: 'probeRes',
      resolve: raw => raw === 'fb' ? scopedFb : undefined,
    })
    const disposeClient = ctx.typert.contexts.registerClient('probeCtx', {
      identity: cand => cand === scopedFb ? 'fb' : undefined,
      resolve: raw => raw === 'fb' ? scopedFb : undefined,
    })
    const hostCfgMatch = (await ctx.typert.contexts.getHost('probeCtx')?.resolve('cfg')) === scopedCfg
    const hostResKind = ctx.typert.contexts.getHost('probeCtx')?.resource
    const clientIdent = ctx.typert.contexts.getClient('probeCtx')?.identity(scopedFb)
    await disposeHostCfg()
    const hostFbMatch = ctx.typert.contexts.getHost('probeCtx')?.resolve('fb') === scopedFb
    await disposeClient()
    await disposeHost()
    emit(id, 2, 'context_host_and_client_adapters', {
      host_cfg_match: hostCfgMatch,
      host_resource: hostResKind,
      client_ident: clientIdent,
      host_fb_match: hostFbMatch,
      host_after_dispose: ctx.typert.contexts.getHost('probeCtx') === undefined,
      client_after_dispose: ctx.typert.contexts.getClient('probeCtx') === undefined,
      change_count: ctxChanges.length,
    })
  } finally {
    await ctx.fiber.dispose()
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_resource_registry_and_client_entry'
  const ctx = await makeCtx()
  try {
    const resChanges: TypertRegistryChange[] = []
    ctx.typert.resources.subscribe(c => { resChanges.push(c) })
    const reservedErr = throwsMsg(() => ctx.typert.resources.register('global' as TypertResourceKind, { field: 'globalId' }), 'reserved for the built-in global resource')
    const opaqueErr = throwsMsg(() => ctx.typert.resources.register('probeRes', {} as TypertResourceDeclaration), 'declares neither a field nor a resolve function')
    const dispField = ctx.typert.resources.register('probeRes', { field: 'fixtureId' })
    const fieldGet = ctx.typert.resources.get('probeRes')
    const dupResErr = throwsMsg(() => ctx.typert.resources.register('probeRes', { field: 'otherId' }), 'already registered')
    await dispField()
    class ProtoRes {
      resolve(): string { return 'prototype-id' }
    }
    const dispProto = ctx.typert.resources.register('probeRes', new ProtoRes())
    const protoVal = ctx.typert.resources.get('probeRes')?.resolve?.({ args: {}, parameters: [] })
    await dispProto()
    emit(id, 1, 'resource_field_resolver_and_global_reserved', {
      reserved_err: reservedErr,
      opaque_err: opaqueErr,
      field_value: fieldGet?.field,
      dup_res_err: dupResErr,
      proto_value: protoVal,
      entries_after: ctx.typert.resources.entries().length,
      change_count: resChanges.length,
    })

    const clientCtx = new Context()
    try {
      await clientCtx.plugin({ inject: clientRegistryInject, apply: applyClientRegistry })
      emit(id, 2, 'client_entry_and_dispose', {
        inject_len: clientRegistryInject.length,
        has_typert: clientCtx.get('typert') !== undefined,
        initial_list_len: clientCtx.typert.list().length,
      })
    } finally {
      await clientCtx.fiber.dispose()
    }
  } finally {
    await ctx.fiber.dispose()
  }
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
