import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createLazyRequire } from './rc/packages/util/lazy-require/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function case1(dir: string): void {
  const id = 'case_1_v01_lazy_init_and_cache_success'
  const g = globalThis as { __lrLoads1?: number }
  g.__lrLoads1 = 0
  writeFileSync(join(dir, 'value.cjs'), 'globalThis.__lrLoads1 += 1; module.exports = { value: 42 };\n', 'utf8')
  const load = createLazyRequire<{ value: number }>('./value.cjs', pathToFileURL(join(dir, 'index.js')).href)
  emit(id, 1, 'deferred_before_first_call', { loads_before: g.__lrLoads1 })
  const first = load()
  const second = load()
  const third = load()
  emit(id, 2, 'cached_same_reference', {
    value: first.value,
    same_1_2: first === second,
    same_1_3: first === third,
    loads_after: g.__lrLoads1,
  })
  delete g.__lrLoads1
  console.log(`CASE_PASS|${id}`)
}

function case2(dir: string): void {
  const id = 'case_2_v02_failed_load_not_cached'
  const load = createLazyRequire<unknown>('./missing.cjs', pathToFileURL(join(dir, 'index.js')).href)
  let t1 = false
  let m1 = false
  try {
    load()
  } catch (err) {
    t1 = true
    m1 = String((err as Error)?.message ?? err).includes('missing.cjs')
  }
  emit(id, 1, 'first_failure', { threw: t1, mentions_spec: m1 })
  let t2 = false
  let m2 = false
  try {
    load()
  } catch (err) {
    t2 = true
    m2 = String((err as Error)?.message ?? err).includes('missing.cjs')
  }
  emit(id, 2, 'second_failure_not_cached', { threw: t2, mentions_spec: m2 })
  console.log(`CASE_PASS|${id}`)
}

function case3(dir: string): void {
  const id = 'case_3_v03_retry_succeeds_after_failure'
  const g = globalThis as { __lrLoads3?: number }
  g.__lrLoads3 = 0
  const load = createLazyRequire<{ recovered: boolean }>('./late.cjs', pathToFileURL(join(dir, 'index.js')).href)
  let firstThrew = false
  try {
    load()
  } catch {
    firstThrew = true
  }
  emit(id, 1, 'fail_before_install', { first_threw: firstThrew, loads_after_fail: g.__lrLoads3 })
  writeFileSync(join(dir, 'late.cjs'), 'globalThis.__lrLoads3 += 1; module.exports = { recovered: true };\n', 'utf8')
  const r2 = load()
  const r3 = load()
  emit(id, 2, 'retry_and_cache', {
    recovered: r2.recovered,
    same_2_3: r2 === r3,
    loads_final: g.__lrLoads3,
  })
  delete g.__lrLoads3
  console.log(`CASE_PASS|${id}`)
}

function case4(dir: string): void {
  const id = 'case_4_v04_falsy_value_cached_and_url_object'
  const g = globalThis as { __lrLoads4?: number }
  g.__lrLoads4 = 0
  writeFileSync(join(dir, 'zero.cjs'), 'globalThis.__lrLoads4 += 1; module.exports = 0;\n', 'utf8')
  const load = createLazyRequire<number>('./zero.cjs', pathToFileURL(join(dir, 'index.js')))
  const v1 = load()
  emit(id, 1, 'url_object_and_falsy_load', { first_value: v1, loads_after_1: g.__lrLoads4 })
  const v2 = load()
  emit(id, 2, 'falsy_value_cached', { second_value: v2, loads_after_2: g.__lrLoads4 })
  delete g.__lrLoads4
  console.log(`CASE_PASS|${id}`)
}

function main(): void {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-lazy-req-'))
  try {
    case1(dir)
    case2(dir)
    case3(dir)
    case4(dir)
    console.log('ALL_SPEC_PASS|4')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

main()
