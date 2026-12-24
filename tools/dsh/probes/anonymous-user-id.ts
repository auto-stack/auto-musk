import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ANONYMOUS_USER_ID_FILE_NAME,
  getOrCreateAnonymousUserId,
} from './rc/packages/identity/anonymous-user-id/src/index.ts'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function case1(root: string): void {
  const id = 'case_1_v01_create_persist_and_nested_dir'
  const h1 = join(root, 'home1')
  const id1 = getOrCreateAnonymousUserId({ env: { DSH_HOME: h1 } })
  const raw1 = readFileSync(join(h1, ANONYMOUS_USER_ID_FILE_NAME), 'utf8')
  emit(id, 1, 'create_and_persist', {
    file_name: ANONYMOUS_USER_ID_FILE_NAME,
    id_valid: UUID_RE.test(id1),
    file_matches: raw1 === `${id1}\n`,
  })

  const h2 = join(root, 'nested', 'sub', 'home2')
  const id2 = getOrCreateAnonymousUserId({ env: { DSH_HOME: h2 } })
  const raw2 = readFileSync(join(h2, ANONYMOUS_USER_ID_FILE_NAME), 'utf8')
  emit(id, 2, 'nested_dir_and_distinct', {
    nested_valid: UUID_RE.test(id2),
    nested_matches: raw2 === `${id2}\n`,
    distinct_homes: id1 !== id2,
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(root: string): void {
  const id = 'case_2_v02_read_existing_and_corrupt_overwrite'
  const h1 = join(root, 'existing')
  const existing = '01234567-89ab-4cde-8f01-23456789abcd'
  writeFileSync(join(h1, ANONYMOUS_USER_ID_FILE_NAME), `  ${existing}\n\n`, 'utf8')
  const got1 = getOrCreateAnonymousUserId({ env: { DSH_HOME: h1 } })
  emit(id, 1, 'read_existing_trimmed', {
    got: got1,
    matched_existing: got1 === existing,
  })

  const h2 = join(root, 'corrupt')
  const file2 = join(h2, ANONYMOUS_USER_ID_FILE_NAME)
  writeFileSync(file2, 'not-a-uuid\n', 'utf8')
  const got2 = getOrCreateAnonymousUserId({ env: { DSH_HOME: h2 } })
  const raw2 = readFileSync(file2, 'utf8')
  emit(id, 2, 'overwrite_corrupt', {
    fresh_valid: UUID_RE.test(got2),
    overwrote_file: raw2 === `${got2}\n`,
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(root: string): void {
  const id = 'case_3_v03_concurrent_winner_and_blocked_home'
  const h1 = join(root, 'race')
  const file1 = join(h1, ANONYMOUS_USER_ID_FILE_NAME)
  const winner = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
  const got1 = getOrCreateAnonymousUserId({
    env: { DSH_HOME: h1 },
    randomUUID: () => {
      writeFileSync(file1, `${winner}\n`, 'utf8')
      return 'ffffffff-0000-4000-8000-000000000000'
    },
  })
  emit(id, 1, 'concurrent_wx_winner', {
    got: got1,
    adopted_winner: got1 === winner,
  })

  const blocked = join(root, 'blocked')
  writeFileSync(blocked, 'occupied\n', 'utf8')
  const got2 = getOrCreateAnonymousUserId({ env: { DSH_HOME: blocked } })
  emit(id, 2, 'blocked_home_best_effort', {
    blocked_valid: UUID_RE.test(got2),
    file_exists: existsSync(join(blocked, ANONYMOUS_USER_ID_FILE_NAME)),
  })
  console.log(`CASE_PASS|${id}`)
}

function case4(root: string): void {
  const id = 'case_4_v04_memoize_and_default_env'
  const h1 = join(root, 'memo')
  const file1 = join(h1, ANONYMOUS_USER_ID_FILE_NAME)
  const first = getOrCreateAnonymousUserId({ env: { DSH_HOME: h1 } })
  rmSync(file1)
  const second = getOrCreateAnonymousUserId({ env: { DSH_HOME: h1 } })
  emit(id, 1, 'deletion_proof_memo', {
    valid: UUID_RE.test(first),
    memo_same_after_rm: first === second,
  })

  const h2 = join(root, 'defenv')
  const prev = process.env.DSH_HOME
  process.env.DSH_HOME = h2
  try {
    const defId = getOrCreateAnonymousUserId()
    const raw = readFileSync(join(h2, ANONYMOUS_USER_ID_FILE_NAME), 'utf8')
    emit(id, 2, 'default_env_fallback', {
      default_env_valid: UUID_RE.test(defId),
      persisted_in_default_env: raw === `${defId}\n`,
    })
  } finally {
    if (prev === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prev
  }
  console.log(`CASE_PASS|${id}`)
}

import { mkdirSync } from 'node:fs'

function main(): void {
  const root = mkdtempSync(join(tmpdir(), 'dsh-aui-'))
  try {
    mkdirSync(join(root, 'existing'), { recursive: true })
    mkdirSync(join(root, 'corrupt'), { recursive: true })
    mkdirSync(join(root, 'race'), { recursive: true })
    case1(root)
    case2(root)
    case3(root)
    case4(root)
    console.log('ALL_SPEC_PASS|4')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

main()
