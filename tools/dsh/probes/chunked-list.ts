import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ChunkedList } from '@deepseek-ai/dsh-chunked-list'
import { appendChunkedList, chunkedListSchema, iterateChunkedList } from '@deepseek-ai/dsh-chunked-list'

const _req = createRequire(path.join(path.dirname(fileURLToPath(import.meta.url)), 'rc', 'packages', 'util', 'chunked-list', 'package.json'))
const { z } = _req('zod') as { z: { number: () => unknown } }

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function case1(): void {
  const c = 'case_1_v01_empty_undefined_and_reference'
  const empty = [...iterateChunkedList(undefined)]
  const withUndef = [...iterateChunkedList(appendChunkedList(undefined, undefined))]
  trace(c, 1, 'empty_and_undefined', {
    emptyLen: empty.length,
    withUndefLen: withUndef.length,
    withUndefIsUndef: withUndef[0] === undefined,
  })

  const value = Object.freeze({ id: 'first' })
  const fetched = [...iterateChunkedList(appendChunkedList(undefined, value))][0]
  trace(c, 2, 'reference_identity', {
    sameRef: fetched === value,
    id: fetched?.id ?? '',
  })
  console.log(`CASE_PASS|${c}`)
}

function case2(): void {
  const c = 'case_2_v02_rollover_and_persistent_prefixes'
  let head: ChunkedList<number> | undefined
  const prefixes: ChunkedList<number>[] = []
  for (let v = 0; v < 200; v += 1) {
    head = appendChunkedList(head, v)
    Object.freeze(head.values)
    Object.freeze(head)
    prefixes.push(head)
  }
  const p63 = prefixes[63]!
  const p64 = prefixes[64]!
  const p65 = prefixes[65]!
  const all200 = [...iterateChunkedList(head)]
  trace(c, 1, 'rollover_sharing', {
    totalLen: all200.length,
    first: all200[0],
    at64: all200[64],
    last: all200[199],
    p64PrevIsP63: p64.previous === p63,
    p65PrevIsP63: p65.previous === p63,
    p63ChunkLen: p63.values.length,
    p64ChunkLen: p64.values.length,
  })

  const branch = [...iterateChunkedList(appendChunkedList(p64, -1))]
  const kept65 = [...iterateChunkedList(p65)]
  trace(c, 2, 'divergent_append_isolation', {
    branchLen: branch.length,
    branchLast: branch[branch.length - 1],
    kept65Len: kept65.length,
    kept65Last: kept65[kept65.length - 1],
  })
  console.log(`CASE_PASS|${c}`)
}

function case3(): void {
  const c = 'case_3_v03_checkpoint_roundtrip_and_rollover'
  const schema = chunkedListSchema(z.number())
  let head: ChunkedList<number> | undefined
  for (let v = 0; v < 130; v += 1) {
    head = appendChunkedList(head, v)
    head = schema.parse(JSON.parse(JSON.stringify(head)))
  }
  const items = [...iterateChunkedList(head)]
  trace(c, 1, 'roundtrip_130', {
    len: items.length,
    first: items[0],
    at63: items[63],
    at64: items[64],
    at127: items[127],
    at128: items[128],
    last: items[129],
  })
  trace(c, 2, 'chunk_chain_shape', {
    headLen: head?.values.length ?? 0,
    prevLen: head?.previous?.values.length ?? 0,
    rootLen: head?.previous?.previous?.values.length ?? 0,
    rootHasPrev: head?.previous?.previous?.previous !== undefined,
  })
  console.log(`CASE_PASS|${c}`)
}

function case4(): void {
  const c = 'case_4_v04_schema_rejects_invalid_checkpoints'
  const schema = chunkedListSchema(z.number())
  const zeros65 = Array.from({ length: 65 }, () => 0)
  const cases = [
    { values: [] },
    { values: zeros65 },
    { values: ['invalid'] },
    { values: [0], extra: true },
    { values: [0], previous: { values: [] } },
    { values: [0], previous: { values: zeros65 } },
    { values: [0], previous: { values: ['invalid'] } },
    { values: [0], previous: { values: [1], extra: true } },
  ]
  const rejectedFlags = cases.map((cp) => {
    try {
      schema.parse(cp)
      return false
    } catch {
      return true
    }
  })
  const safeFailFlags = cases.map(cp => !schema.safeParse(cp).success)
  trace(c, 1, 'parse_rejects_matrix', { rejectedFlags })
  trace(c, 2, 'safe_parse_rejects_matrix', { safeFailFlags })
  console.log(`CASE_PASS|${c}`)
}

function main(): void {
  case1()
  case2()
  case3()
  case4()
  console.log('ALL_SPEC_PASS|4')
}

main()
