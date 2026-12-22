import { Context } from '@deepseek-ai/cordis'
import FileReferenceService, {
  FILE_REFERENCE_PROMPT,
  activeAtToken,
  formatFileMention,
} from '@deepseek-ai/dsh-file-reference'

function emit(case_id: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: case_id, step, op, ...payload }))
}

function norm(v: unknown): unknown {
  return v === undefined ? null : v
}

class StubFileRef extends FileReferenceService {
  async list(): Promise<any[]> {
    return []
  }
}

function case1(): void {
  const id = 'case_1_v01_active_at_token_plain_and_email'
  emit(id, 1, 'plain', {
    a1: norm(activeAtToken('@src/in', 7)),
    a2: norm(activeAtToken('read @foo.ts now', 12)),
  })
  emit(id, 2, 'boundary', {
    email: norm(activeAtToken('user@example.com', 16)),
    doubleAt: norm(activeAtToken('@@foo', 5)),
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_v02_active_at_token_quoted'
  emit(id, 1, 'quoted_open', {
    q1: norm(activeAtToken('open @"my dir/fi', 16)),
    q3: norm(activeAtToken('a\t@"tab path', 12)),
  })
  emit(id, 2, 'quoted_closed', {
    q2: norm(activeAtToken('@"closed" x', 11)),
    q4: norm(activeAtToken('x@"nope', 7)),
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_v03_format_file_mention_and_prompt'
  emit(id, 1, 'format', {
    f1: norm(formatFileMention({ path: 'src/a.ts', kind: 'file' }, false)),
    f2: norm(formatFileMention({ path: 'src/a.ts', kind: 'file' }, true)),
    f3: norm(formatFileMention({ path: 'my dir', kind: 'directory' }, false)),
    f4: norm(formatFileMention({ path: 'my file.ts', kind: 'file' }, false)),
    f7: norm(formatFileMention({ path: 'src', kind: 'directory' }, false)),
  })
  emit(id, 2, 'reject_and_prompt', {
    f5: norm(formatFileMention({ path: 'bad"quote', kind: 'file' }, false)),
    f6: norm(formatFileMention({ path: 'bad\nctrl', kind: 'file' }, false)),
    promptLen: FILE_REFERENCE_PROMPT.length,
    prompt: FILE_REFERENCE_PROMPT,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_service_mount_and_dispose'
  const ctx = new Context()
  const fiber = await ctx.plugin(StubFileRef)
  emit(id, 1, 'mounted', { mounted: ctx.get('fileReferences') !== undefined })
  await fiber.dispose()
  emit(id, 2, 'disposed', { mountedAfter: ctx.get('fileReferences') !== undefined })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  case1()
  case2()
  case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
