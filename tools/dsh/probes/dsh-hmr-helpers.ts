import { mkdtempSync, realpathSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import { handleError } from './rc/packages/boot/hmr/src/error.ts'
import { ModuleFiles } from './rc/packages/boot/hmr/src/module-files.ts'
import { PackageManifests } from './rc/packages/boot/hmr/src/package-manifest.ts'
import { watchConfig } from './rc/packages/boot/hmr/src/watch-config.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_error_strict_guard_and_frames'
  const root = mkdtempSync(join(tmpdir(), 'dsh109-err-'))
  const file = join(root, 'broken.ts')
  writeFileSync(file, 'const broken = ;\n')
  const ctx = new Context()
  const warns: unknown[] = []
  ctx.logger.warn = ((m: unknown) => { warns.push(m) }) as typeof ctx.logger.warn
  try {
    const unrecognized: unknown[] = [null, 'failure', {}, { errors: null }, { errors: [null] }, { errors: [7] }, { errors: [{}] }, { errors: [{ text: 7 }] }]
    for (const u of unrecognized) handleError(ctx, u)
    emit(id, 1, 'unrecognized_forwarded', {
      warn_count: warns.length,
      non_string_text_forwarded: warns[7] === unrecognized[7],
    })

    warns.length = 0
    handleError(ctx, {
      errors: [
        { text: 'without location' },
        { text: 'unexpected token', location: { file, line: 1, column: 15 } },
        { text: 'source disappeared', location: { file: join(root, 'missing.ts'), line: 1, column: 1 } },
      ],
    })
    const missingErr = warns[2] as { code?: string } | undefined
    emit(id, 2, 'locations_and_enoent', {
      warn_count: warns.length,
      first_text: warns[0],
      second_has_message: typeof warns[1] === 'string' && warns[1].includes('unexpected token'),
      third_code: missingErr?.code,
    })
  } finally {
    await ctx.fiber.dispose()
    rmSync(root, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_module_files_clock_compare_observe'
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dsh109-mf-')))
  try {
    const f1 = join(root, 'a.mjs')
    const f2 = join(root, 'b.mjs')
    writeFileSync(f1, 'export const a = 1\n')
    const u1 = pathToFileURL(f1).href
    const u2 = pathToFileURL(f2).href
    const mf = new ModuleFiles()
    const t0 = mf.now()
    const c1 = mf.compare([u1, u2])
    emit(id, 1, 'initial_clock_and_compare', {
      clock_positive: t0 > 0,
      u2_missing_stale: c1.stale.has(u2),
      u2_seen_undefined: c1.seen.get(u2) === undefined,
      u1_seen_present: typeof c1.seen.get(u1) === 'string',
    })

    mf.observe([u1], { seen: c1.seen, at: t0 })
    const c2 = mf.compare([u1])
    writeFileSync(f1, 'export const a = 22222\n')
    const c3 = mf.compare([u1])
    mf.refresh([u1])
    const c4 = mf.compare([u1])
    emit(id, 2, 'observe_and_detect_change', {
      unchanged_stale: c2.stale.has(u1),
      changed_stale: c3.stale.has(u1),
      after_refresh_stale: c4.stale.has(u1),
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_package_manifest_parse_and_scope'
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dsh109-pm-')))
  const pm = new PackageManifests()
  try {
    const pkgDir = join(root, 'pkg')
    mkdirSync(pkgDir, { recursive: true })
    const manifest = join(pkgDir, 'package.json')
    writeFileSync(manifest, '\uFEFF{"name":"pkg","type":"module","exports":"./a.mjs"}')
    const fn = Reflect.get(pm, 'readPackageConfigFromDisk') as (p: string, c?: { base: string; specifier?: string }) => { data: { name?: string; type: string; exports?: unknown }; serialized: unknown[] } | undefined
    const parsed = fn.call(pm, manifest)
    emit(id, 1, 'parse_bom_and_fields', {
      has_parsed: parsed !== undefined,
      type_val: parsed?.data.type,
      exports_val: parsed?.data.exports,
      serialized_len: parsed?.serialized.length,
    })

    writeFileSync(manifest, '{"type":1}')
    let badCode = ''
    try {
      fn.call(pm, manifest, { base: 'data:text/javascript,export{}', specifier: 'pkg' })
    } catch (err) {
      badCode = (err as { code?: string }).code ?? ''
    }
    writeFileSync(manifest, '{"name":"\\ud800"}')
    let loneCode = ''
    try {
      fn.call(pm, manifest)
    } catch (err) {
      loneCode = (err as { code?: string }).code ?? ''
    }
    pm.invalidate(manifest)
    pm.dispose()
    emit(id, 2, 'invalid_configs_and_dispose', {
      bad_type_code: badCode,
      lone_surrogate_code: loneCode,
    })
  } finally {
    pm.dispose()
    rmSync(root, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_watch_config_lifecycle_and_errors'
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dsh109-wc-')))
  const ctx = new Context()
  try {
    const regularFile = join(root, 'regular')
    writeFileSync(regularFile, '')
    let parentErr = false
    try {
      await watchConfig(ctx, join(regularFile, 'plugins.yml'), {}, () => {})
    } catch (err) {
      parentErr = err instanceof Error && err.message.includes('config watch parent is not a directory')
    }
    const target = join(root, 'plugins.yml')
    const disp1 = await watchConfig(ctx, target, {}, () => {})
    let dupErr = false
    try {
      await watchConfig(ctx, target, {}, () => {})
    } catch (err) {
      dupErr = err instanceof Error && err.message.includes('config path already registered')
    }
    emit(id, 1, 'guards_and_duplicate', {
      parent_not_dir_err: parentErr,
      duplicate_path_err: dupErr,
    })

    await disp1()
    const disp2 = await watchConfig(ctx, target, {}, () => {})
    let dupWhileReregistered = false
    try {
      await watchConfig(ctx, target, {}, () => {})
    } catch (err) {
      dupWhileReregistered = err instanceof Error && err.message.includes('config path already registered')
    }
    await disp2()
    const warns: unknown[] = []
    ctx.logger.warn = ((m: unknown) => { warns.push(m) }) as typeof ctx.logger.warn
    writeFileSync(target, 'v1\n')
    const disp3 = await watchConfig(ctx, target, { awaitWriteFinish: false }, () => Promise.reject(new Error('reload boom')))
    writeFileSync(target, 'v2\n')
    const deadline = Date.now() + 5000
    while (Date.now() < deadline && !warns.some((w) => w instanceof Error && w.message.includes('reload boom'))) {
      await new Promise((r) => setTimeout(r, 25))
    }
    const rejectedRefreshLogged = warns.some((w) => w instanceof Error && w.message.includes('reload boom'))
    await disp3()
    emit(id, 2, 'dispose_and_reregister', {
      reregister_is_fn: typeof disp2 === 'function',
      dup_while_reregistered: dupWhileReregistered,
      third_register_is_fn: typeof disp3 === 'function',
      rejected_refresh_logged: rejectedRefreshLogged,
    })
  } finally {
    await ctx.fiber.dispose()
    rmSync(root, { recursive: true, force: true })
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
