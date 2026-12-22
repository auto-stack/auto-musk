import { Context } from '@deepseek-ai/cordis'
import PtcRuntime, {
  DUNDER_MEMBER,
  PORTABLE_RESERVED_WORDS,
  RESERVED_BINDING_GLOBALS,
  RESERVED_ERROR_MEMBERS,
} from '@deepseek-ai/dsh-ptc-runtime'

function emit(case_id: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: case_id, step, op, ...payload }))
}

class StubPtc extends PtcRuntime {
  readonly language = 'typescript'
  readonly isolation = 'worker-thread'
  resolve(req: any): any { return req }
  async run(): Promise<any> { return { value: null, stdout: '', stderr: '' } }
}

function case1(): void {
  const id = 'case_1_v01_reserved_globals_and_error_members'
  emit(id, 1, 'globals', {
    count: RESERVED_BINDING_GLOBALS.size,
    console: RESERVED_BINDING_GLOBALS.has('console'),
    dshMain: RESERVED_BINDING_GLOBALS.has('__dsh_main__'),
    builtins: RESERVED_BINDING_GLOBALS.has('__builtins__'),
    name: RESERVED_BINDING_GLOBALS.has('__name__'),
    debug: RESERVED_BINDING_GLOBALS.has('__debug__'),
    tools: RESERVED_BINDING_GLOBALS.has('tools'),
  })
  emit(id, 2, 'error_members', {
    count: RESERVED_ERROR_MEMBERS.size,
    name: RESERVED_ERROR_MEMBERS.has('name'),
    message: RESERVED_ERROR_MEMBERS.has('message'),
    stack: RESERVED_ERROR_MEMBERS.has('stack'),
    args: RESERVED_ERROR_MEMBERS.has('args'),
    withTb: RESERVED_ERROR_MEMBERS.has('with_traceback'),
    addNote: RESERVED_ERROR_MEMBERS.has('add_note'),
    tool: RESERVED_ERROR_MEMBERS.has('tool'),
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_v02_dunder_member_regex'
  emit(id, 1, 'dunder_pos', {
    m1: DUNDER_MEMBER.test('__x__'),
    m2: DUNDER_MEMBER.test('__class__'),
    m3: DUNDER_MEMBER.test('__a b__'),
    m4: DUNDER_MEMBER.test('___ __'),
  })
  emit(id, 2, 'dunder_neg', {
    empty: DUNDER_MEMBER.test('____'),
    short: DUNDER_MEMBER.test('__'),
    oneSide: DUNDER_MEMBER.test('__foo'),
    newline: DUNDER_MEMBER.test('__a\nb__'),
    plain: DUNDER_MEMBER.test('toolName'),
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_v03_portable_reserved_words'
  emit(id, 1, 'reserved_js', {
    count: PORTABLE_RESERVED_WORDS.size,
    await: PORTABLE_RESERVED_WORDS.has('await'),
    class: PORTABLE_RESERVED_WORDS.has('class'),
    eval: PORTABLE_RESERVED_WORDS.has('eval'),
    arguments: PORTABLE_RESERVED_WORDS.has('arguments'),
    myTool: PORTABLE_RESERVED_WORDS.has('myTool'),
  })
  emit(id, 2, 'reserved_py', {
    lambda: PORTABLE_RESERVED_WORDS.has('lambda'),
    None: PORTABLE_RESERVED_WORDS.has('None'),
    match: PORTABLE_RESERVED_WORDS.has('match'),
    type: PORTABLE_RESERVED_WORDS.has('type'),
    underscore: PORTABLE_RESERVED_WORDS.has('_'),
    DEF: PORTABLE_RESERVED_WORDS.has('DEF'),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_service_defaults_and_dispose'
  const ctx = new Context()
  const fiber = ctx.plugin(StubPtc)
  await fiber.await?.()
  await Promise.resolve()
  const svc: any = ctx.get('ptcRuntime')
  await svc.release({})
  emit(id, 1, 'defaults', {
    mounted: svc !== undefined,
    fmt: svc.programFormat,
    retains: svc.retainsState,
    instr: svc.executionInstructions,
    sbxUndef: svc.sandboxMode === undefined,
    tmoUndef: svc.timeout === undefined,
    relFulfilled: true,
  })
  await fiber.dispose()
  await Promise.resolve()
  emit(id, 2, 'disposed', {
    mountedAfter: ctx.get('ptcRuntime') !== undefined,
  })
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
