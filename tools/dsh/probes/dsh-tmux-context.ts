// Differential probe for PLAN-271 (`@deepseek-ai/dsh-tmux-context`).
import {
  apply,
  inject,
  name,
} from './rc/packages/context/tmux-context/src/index.ts'

function makeHarness(hasShell: boolean) {
  const st: {
    warnings: string[]
    cmds: string[]
    exitCode: number
    stdout: string
    projOpts: any
    projState: any
    listener: any
    onOpts: any
  } = {
    warnings: [],
    cmds: [],
    exitCode: 0,
    stdout: 'dev\\t2\\teditor\\t1\\t%7\\t1\\t0\\tb5d4,200x50,0,0,7',
    projOpts: null,
    projState: null,
    listener: null,
    onOpts: null,
  }
  const shell = hasShell
    ? {
        resolve: (req: any) => {
          st.cmds.push(req.command)
          return req
        },
        execute: async () => ({
          result: async () => ({
            exitCode: st.exitCode,
            stdout: { text: st.stdout },
          }),
        }),
      }
    : undefined
  const ctx: any = {
    fiber: { assertActive: () => {} },
    logger: { warn: (m: string) => { st.warnings.push(m) } },
    sessionProjections: {
      async register(opts: any) {
        st.projOpts = opts
        st.projState = opts.init()
        return { stateOf: () => st.projState }
      },
    },
    on(event: string, fn: any, opts: any) {
      if (event === 'agent/pre-step') {
        st.listener = fn
        st.onOpts = opts
      }
      return () => {}
    },
    get: (k: string) => (k === 'shell' ? shell : undefined),
  }
  return { ctx, st }
}

async function runStep(st: any, turn: number, step: number, aborted: boolean) {
  const ac = new AbortController()
  if (aborted) ac.abort()
  return st.listener(
    { agent: { session: {} }, turn, step, signal: ac.signal },
    async () => ({ kind: 'enter', messages: [] }),
  )
}

async function case1() {
  const { ctx, st } = makeHarness(true)
  await apply(ctx, {})
  const d1 = await runStep(st, 1, 1, false)
  const msg0 = d1.messages[0]
  const txt1 = msg0.content[0].text
  st.projState = st.projOpts.apply(st.projState, {
    type: 'user/message',
    time: 1700000000000,
    data: { source: { kind: name }, content: msg0.content },
  })
  const d2 = await runStep(st, 2, 1, false)
  const d3 = await runStep(st, 2, 2, false)
  st.stdout = 'dev\\t3\\tlogs\\t0\\t%9\\t1\\t1\\tabcd,100x40,0,0,9'
  const d4 = await runStep(st, 3, 1, false)
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_inject_and_dedup',
    step: 1,
    op: 'inject_and_dedup',
    name,
    projKey: st.projOpts.key,
    injectCount: inject.length,
    firstCount: d1.messages.length,
    firstText: txt1,
    hasTtyCheck: Boolean(st.cmds[0]?.includes('ps -o tty= -p ') && st.onOpts?.prepend === true),
    dupCount: d2.messages.length,
    step2Count: d3.messages.length,
    changedCount: d4.messages.length,
    cmdCalls: st.cmds.length,
  })}`)
  console.log('CASE_PASS|case_1_inject_and_dedup')
}

async function case2() {
  const h1 = makeHarness(false)
  await apply(h1.ctx, {})
  const noShellLen = (await runStep(h1.st, 1, 1, false)).messages.length

  const h2 = makeHarness(true)
  await apply(h2.ctx, {})
  h2.st.exitCode = 1
  const nonzeroExitLen = (await runStep(h2.st, 1, 1, false)).messages.length
  h2.st.exitCode = 0
  h2.st.stdout = 'only\\tthree\\tfields'
  const badFieldsLen = (await runStep(h2.st, 1, 1, false)).messages.length
  h2.st.stdout = 'dev\\t2\\teditor\\t1\\t\\t1\\t0\\tlayout'
  const emptyPaneLen = (await runStep(h2.st, 1, 1, false)).messages.length
  h2.st.stdout = 'dev\\t2\\teditor\\t1\\t%7\\t1\\t0\\tlayout'
  const abortedLen = (await runStep(h2.st, 1, 1, true)).messages.length

  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_noop_paths',
    step: 1,
    op: 'noop_paths',
    noShellLen,
    nonzeroExitLen,
    badFieldsLen,
    emptyPaneLen,
    abortedLen,
  })}`)
  console.log('CASE_PASS|case_2_noop_paths')
}

async function case3() {
  const { ctx, st } = makeHarness(true)
  let negMsg = ''
  try {
    await apply(ctx, { refreshIntervalMs: -1 })
  } catch (e: any) {
    negMsg = e?.message ?? String(e)
  }
  let fltMsg = ''
  try {
    await apply(ctx, { refreshIntervalMs: 1.5 })
  } catch (e: any) {
    fltMsg = e?.message ?? String(e)
  }
  await apply(ctx, { refreshIntervalMs: 60000 })
  const fSl = st.projOpts.apply(null, {
    type: 'user/message',
    time: 100,
    data: {
      source: { kind: name },
      content: [{ type: 'text', text: 'single-line-no-newline' }],
    },
  })
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_config_and_resilience',
    step: 1,
    op: 'config_and_resilience',
    negMsg,
    fltMsg,
    singleLineState: fSl.state,
    projKey: st.projOpts.key,
  })}`)
  console.log('CASE_PASS|case_3_config_and_resilience')
}

await case1()
await case2()
await case3()
console.log('ALL_SPEC_PASS|3')
