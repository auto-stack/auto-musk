// Behavioral trace probe for PLAN-258 (`@deepseek-ai/dsh-typert-loader`).
import { Context } from './rc/vendor/cordis/src/index.ts'
import * as typertLoader from './rc/packages/typert/loader/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function strictCodec(typeSymbol: string) {
  return { mode: 'strict' as const, typeSymbol, create: () => ({}) }
}

function baseManifest() {
  return {
    package: 'pkg',
    face: 'host' as const,
    schemas: [] as unknown[],
    model: { services: [] as unknown[], events: [] as unknown[], objects: [] as unknown[] },
    invocations: [] as unknown[],
  }
}

function validInv() {
  return {
    id: 'pkg#goals/create',
    service: 'goals',
    namespace: 'goals',
    method: 'create',
    invocation: { kind: 'direct' as const },
    parameters: [{ name: 'request', wire: 'request', source: 'json' as const, codec: strictCodec('pkg#Request') }],
    result: strictCodec('pkg#Result'),
    sourceLocation: { file: 'src/index.ts', line: 1, column: 1 },
  }
}

async function main(): Promise<void> {
  // Case 1: constants and top-level manifest validation errors
  let badPkg = false
  try { typertLoader.validateTypertManifest('pkg', { ...baseManifest(), package: 'other' }) } catch (e) {
    badPkg = String(e).includes('must be owned by the package that exports it')
  }
  let badFace = false
  try { typertLoader.validateTypertManifest('pkg', { ...baseManifest(), face: 'client' }) } catch (e) {
    badFace = String(e).includes('TYPERT.face is not "host"')
  }
  let badSchemas = false
  try { typertLoader.validateTypertManifest('pkg', { ...baseManifest(), schemas: {} }) } catch (e) {
    badSchemas = String(e).includes('TYPERT.schemas must be an array')
  }
  emit('case_1_manifest_validation', 1, 'constants', {
    exportKey: typertLoader.TYPERT_HOST_EXPORT,
    name: typertLoader.name,
    injectLen: typertLoader.inject.length,
    inject0: typertLoader.inject[0],
    inject1: typertLoader.inject[1],
  })
  emit('case_1_manifest_validation', 2, 'top_level_errors', { badPkg, badFace, badSchemas })
  console.log('CASE_PASS|case_1_manifest_validation')

  // Case 2: lazy projection getter non-invocation + invocation error guards
  let hits = 0
  const invLazy = validInv()
  Object.defineProperty(invLazy.result, 'jsonSchema', {
    enumerable: true,
    configurable: true,
    get() {
      hits += 1
      return {}
    },
  })
  typertLoader.validateTypertManifest('pkg', { ...baseManifest(), invocations: [invLazy] })

  let badSource = false
  try {
    const inv = validInv()
    typertLoader.validateTypertManifest('pkg', {
      ...baseManifest(),
      invocations: [{ ...inv, parameters: [{ ...inv.parameters[0], source: 'future' }] }],
    })
  } catch (e) {
    badSource = String(e).includes('parameter source must be "json" or "lookup"')
  }

  let dupWire = false
  try {
    const inv = validInv()
    typertLoader.validateTypertManifest('pkg', {
      ...baseManifest(),
      invocations: [{
        ...inv,
        parameters: [inv.parameters[0], { ...inv.parameters[0], name: 'again' }],
      }],
    })
  } catch (e) {
    dupWire = String(e).includes('repeats wire field "request"')
  }

  let badLine = false
  try {
    const inv = validInv()
    typertLoader.validateTypertManifest('pkg', {
      ...baseManifest(),
      invocations: [{ ...inv, sourceLocation: { file: 'src/index.ts', line: 0, column: 1 } }],
    })
  } catch (e) {
    badLine = String(e).includes('sourceLocation.line must be a positive integer')
  }

  emit('case_2_invocation_validation', 1, 'lazy_getter', { getterCalled: hits })
  emit('case_2_invocation_validation', 2, 'invocation_errors', { badSource, dupWire, badLine })
  console.log('CASE_PASS|case_2_invocation_validation')

  // Case 3: export-map resolution + apply unset baseUrl guard + explicit package registration
  const { mkdtemp, mkdir, rm, writeFile } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { pathToFileURL } = await import('node:url')

  let unsetBase = false
  try { await typertLoader.apply(new Context(), { packages: [] }) } catch (e) {
    unsetBase = String(e).includes('ctx.baseUrl is unset')
  }

  const root = await mkdtemp(join(tmpdir(), 'dsh-258-probe-'))
  try {
    const okDir = join(root, 'node_modules', '@fixture', 'ok')
    await mkdir(okDir, { recursive: true })
    await writeFile(join(okDir, 'package.json'), JSON.stringify({
      name: '@fixture/ok',
      type: 'module',
      exports: { './package.json': './package.json', './typert': './typert.host.js' },
    }))
    await writeFile(join(okDir, 'typert.host.js'), [
      'export const TYPERT = {',
      "  package: '@fixture/ok',",
      "  face: 'host',",
      '  schemas: [{ name: "Item", create: () => ({}) }],',
      '  model: { services: [], events: [], objects: [] },',
      '  invocations: [],',
      '}',
      '',
    ].join('\n'))

    const condDir = join(root, 'node_modules', '@fixture', 'cond')
    await mkdir(condDir, { recursive: true })
    await writeFile(join(condDir, 'package.json'), JSON.stringify({
      name: '@fixture/cond',
      type: 'module',
      exports: { './package.json': './package.json', './typert': { default: './cond.host.js' } },
    }))
    await writeFile(join(condDir, 'cond.host.js'), [
      'export const TYPERT = {',
      "  package: '@fixture/cond',",
      "  face: 'host',",
      '  schemas: [{ name: "Cond", create: () => ({}) }],',
      '  model: { services: [], events: [], objects: [] },',
      '  invocations: [],',
      '}',
      '',
    ].join('\n'))

    const badDir = join(root, 'node_modules', '@fixture', 'badexp')
    await mkdir(badDir, { recursive: true })
    await writeFile(join(badDir, 'package.json'), JSON.stringify({
      name: '@fixture/badexp',
      type: 'module',
      exports: { './package.json': './package.json', './typert': 42 },
    }))

    const regs: unknown[] = []
    const ctx = new Context()
    ctx.baseUrl = pathToFileURL(join(root, 'cordis.yml')).href
    ctx.provide('typert', { register: (m: unknown) => { regs.push(m); return async () => {} } } as never)
    ctx.provide('loader', { entries: () => [] } as never)
    await typertLoader.apply(ctx, { packages: ['@fixture/ok', '@fixture/cond'] })

    let badExport = false
    const ctxBad = new Context()
    ctxBad.baseUrl = pathToFileURL(join(root, 'cordis.yml')).href
    ctxBad.provide('typert', { register: () => async () => {} } as never)
    ctxBad.provide('loader', { entries: () => [] } as never)
    try {
      await typertLoader.apply(ctxBad, { packages: ['@fixture/badexp'] })
    } catch (e) {
      badExport = String(e).includes('must be a string or an object with a string default')
    }
    await ctxBad.fiber.dispose()

    emit('case_3_exports_and_apply', 1, 'exports', {
      okRegistered: regs.some(r => (r as { package?: string }).package === '@fixture/ok'),
      condRegistered: regs.some(r => (r as { package?: string }).package === '@fixture/cond'),
      badExport,
    })
    emit('case_3_exports_and_apply', 2, 'apply', { unsetBase, regCount: regs.length })
    await ctx.fiber.dispose()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
  console.log('CASE_PASS|case_3_exports_and_apply')
  console.log('ALL_SPEC_PASS|3')
}

await main()
