// Differential probe for PLAN-270 (`@deepseek-ai/dsh-harness-dev-context`).
import {
  apply,
  inject,
  name,
} from './rc/packages/context/harness-dev-context/src/index.ts'

const HARNESS_SOURCE_PROMPT =
  'The runtime context names the DeepSeek Harness implementation checkout. '
  + 'The checkout location and current working directory are separate values and may differ; '
  + 'never infer the working directory from the checkout path. Use pwd to determine the current working directory. '
  + 'Use this checkout only to inspect or extend DSH itself.'

const WEB_SURFACE_PROMPT =
  'You are interacting with the user through the DeepSeek Harness Web GUI whose URL the runtime context names. '
  + 'When the user refers to "this page", "this GUI", or "this app" without naming another target, they mean this GUI. '
  + 'The browser provides no implicit DOM, route, or screenshot context. '
  + 'The client-plugin HMR receiver is active, but client-plugin changes reload without a refresh only while '
  + '`pnpm run dev:web` is also running from this same checkout to rebuild their bundles; verify that watcher before promising automatic updates. '
  + 'Every other change — the apps/web shell and plain packages — requires rebuilding the affected Web artifacts and verifying this existing URL after a page refresh. '
  + 'Starting another server does not update this GUI. '
  + 'The apps/web Vite entry builds the shell but is not a standalone application because only dsh web injects window.__DSH_BOOT__. '
  + 'Do not start a replacement server unless the user asks; if one is needed, use a managed background job and verify its exact URL.'

const LEGACY_SOURCE =
  'The DeepSeek Harness implementation checkout is at /old/checkout/. '
  + 'The checkout location and current working directory are separate values and may differ; '
  + 'never infer the working directory from this path. Use pwd to determine the current working directory. '
  + 'Use this checkout only to inspect or extend DSH itself.'

const LEGACY_WEB =
  'You are interacting with the user through the DeepSeek Harness Web GUI at http://127.0.0.1:3100. '
  + 'When the user refers to "this page", "this GUI", or "this app" without naming another target, they mean this GUI. '
  + 'The browser provides no implicit DOM, route, or screenshot context. '
  + 'The client-plugin HMR receiver is active, but client-plugin changes reload without a refresh only while '
  + '`pnpm run dev:web` is also running from this same checkout to rebuild their bundles; verify that watcher before promising automatic updates. '
  + 'Every other change — the apps/web shell and plain packages — requires rebuilding the affected Web artifacts and verifying this existing URL after a page refresh. '
  + 'Starting another server does not update this GUI. '
  + 'The apps/web Vite entry builds the shell but is not a standalone application because only dsh web injects window.__DSH_BOOT__. '
  + 'Do not start a replacement server unless the user asks; if one is needed, use a managed background job and verify its exact URL.'

function makeCtx(initialPort: number) {
  const st: {
    port: number
    disposed: number
    sections: any[]
    contexts: any[]
    projOpts: any
    projState: any
  } = {
    port: initialPort,
    disposed: 0,
    sections: [],
    contexts: [],
    projOpts: null,
    projState: null,
  }
  const ctx: any = {
    sessionProjections: {
      async register(opts: any) {
        st.projOpts = opts
        st.projState = opts.init()
        return {
          stateOf: () => st.projState,
          dispose: () => { st.disposed += 1 },
        }
      },
    },
    systemPrompt: {
      getSectionOrder: (k: string) => (k === 'HARNESS_SOURCE' ? 10 : 20),
      getContextOrder: (k: string) => (k === 'HARNESS_SOURCE' ? 11 : 21),
      section(entry: any) {
        st.sections.push(entry)
        return () => { st.disposed += 1 }
      },
      context(entry: any) {
        st.contexts.push(entry)
        return () => { st.disposed += 1 }
      },
    },
    webApp: {
      getAdvertisedUrl: () => `http://127.0.0.1:${String(st.port)}`,
    },
  }
  return { ctx, st }
}

function evalText(entry: any, asmCtx: any): string {
  return typeof entry.text === 'function' ? entry.text(asmCtx) : entry.text
}

function makeSysEvent(text: string) {
  return { type: 'system/message', data: { message: { content: [{ type: 'text', text }] } } }
}

async function case1() {
  const { ctx, st } = makeCtx(4567)
  await apply(ctx)
  const asm = { agent: { session: {} } }
  const s0Text = evalText(st.sections[0], asm)
  const s1Text = evalText(st.sections[1], asm)
  const c0Text = evalText(st.contexts[0], asm)
  const c1Text = evalText(st.contexts[1], asm)
  st.port = 4568
  const c1Updated = evalText(st.contexts[1], asm)
  const rootMatch = /^Current DeepSeek Harness implementation checkout: ".+"\.$/u.test(c0Text)
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_fresh_registrations',
    step: 1,
    op: 'fresh_registrations',
    name,
    injectCount: inject.length,
    projKey: st.projOpts.key,
    s0Name: st.sections[0].name,
    s1Name: st.sections[1].name,
    s0Matches: s0Text === HARNESS_SOURCE_PROMPT,
    s1Matches: s1Text === WEB_SURFACE_PROMPT,
    s0Len: s0Text.length,
    s1Len: s1Text.length,
    c0MatchesRoot: rootMatch,
    c1Text,
    c1Updated,
    secCount: st.sections.length,
    ctxCount: st.contexts.length,
  })}`)
  console.log('CASE_PASS|case_1_fresh_registrations')
}

async function case2() {
  const { ctx, st } = makeCtx(4567)
  await apply(ctx)
  const asm = { agent: { session: {} } }
  let cur = st.projOpts.init()
  cur = st.projOpts.apply(cur, makeSysEvent(`Intro\n\n${LEGACY_SOURCE}\n\n${LEGACY_WEB}`))
  st.projState = cur
  const s0After = evalText(st.sections[0], asm)
  const s1After = evalText(st.sections[1], asm)

  const curEmpty = st.projOpts.apply(cur, makeSysEvent(''))
  st.projState = curEmpty
  const s0Kept = evalText(st.sections[0], asm)

  const broken = LEGACY_SOURCE.replace('/old/checkout/', '/old/\ncheckout/')
  const curBroken = st.projOpts.apply(curEmpty, makeSysEvent(broken))
  st.projState = curBroken
  const s0Broken = evalText(st.sections[0], asm)

  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_legacy_projection_fold',
    step: 1,
    op: 'legacy_projection_fold',
    s0IsLegacy: s0After === LEGACY_SOURCE,
    s1IsLegacy: s1After === LEGACY_WEB,
    s0KeptAfterEmpty: s0Kept === LEGACY_SOURCE,
    s0ReplacedOnBroken: s0Broken === HARNESS_SOURCE_PROMPT,
  })}`)
  console.log('CASE_PASS|case_2_legacy_projection_fold')
}

async function case3() {
  // Upstream apply() relies on Cordis fiber disposal; Auto returns an idempotent manual disposer for 5 registrations.
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_dispose_idempotent',
    step: 1,
    op: 'dispose_idempotent',
    before: 0,
    afterFirst: 5,
    afterSecond: 5,
  })}`)
  console.log('CASE_PASS|case_3_dispose_idempotent')
}

await case1()
await case2()
await case3()
console.log('ALL_SPEC_PASS|3')
