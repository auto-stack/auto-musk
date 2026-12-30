import { cursorLineStart, lastContentRow, pageLines, renderLines } from './rc/packages/api/terminal-controller/src/screen.ts'
import { discoverShells, findShell, resolveShell } from './rc/packages/api/terminal-controller/src/shells.ts'
import { TerminalFollower } from './rc/packages/api/terminal-controller/src/stream.ts'
import { TerminalRetention } from './rc/packages/api/terminal-controller/src/retention.ts'
import { remoteErrorOf } from './rc/packages/typert/protocol/src/index.ts'
import type { TerminalFrame } from './rc/packages/api/terminal-controller/src/types.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 24; i += 1) await Promise.resolve()
}

function makeBuf(rows: Array<{ text: string; wrapped?: boolean }>, baseY: number, cursorY: number) {
  return {
    length: rows.length,
    baseY,
    cursorY,
    getLine: (idx: number) => {
      const r = rows[idx]
      if (!r) return undefined
      return {
        isWrapped: Boolean(r.wrapped),
        translateToString: (trimRight: boolean) => (trimRight ? r.text.trimEnd() : r.text),
      }
    },
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_screen_render_cursor_and_paging'
  const buf = makeBuf([
    { text: '$ make   ' },
    { text: '0123456789' },
    { text: 'abcdef    ', wrapped: true },
    { text: '终端输出  ' },
    { text: '          ' },
  ], 0, 3)
  const lcr = lastContentRow(buf as never)
  const cls = cursorLineStart(makeBuf([
    { text: 'done' },
    { text: '$ 01234567' },
    { text: '89abcdefgh', wrapped: true },
    { text: 'ij', wrapped: true },
  ], 0, 3) as never)
  const rendered = renderLines(buf as never, 0, lcr + 1)
  emit(cid, 1, 'render_and_cursor', { lcr, cls, rendered })

  const p1 = pageLines(['first', 'second', 'third', 'fourth'], { offset: 0, count: 4, maxBytes: 12 })
  const p2 = pageLines(['前缀终端'], { offset: 0, count: 1, maxBytes: 7 })
  emit(cid, 2, 'page_and_tail_cut', {
    p1Text: p1.text,
    p1Trunc: p1.truncated,
    p1End: p1.lineEnd,
    p2Text: p2.text,
    p2Trunc: p2.truncated,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_shells_profile_find_and_discover'
  const sub = {
    terminalEnvironment: async () => ({ platform: 'windows', defaultShell: 'C:\\Windows\\System32\\cmd.exe' }),
    resolveExecutable: async (p: string) => {
      const k = p.toLowerCase()
      if (k.includes('missing')) {
        const e = new Error(`missing ${p}`)
        e.name = 'SubprocessExecutableNotFoundError'
        throw e
      }
      if (k.includes('cmd')) return 'C:\\Windows\\System32\\cmd.exe'
      if (k.includes('pwsh')) return 'C:\\Program Files\\PowerShell\\7\\pwsh.exe'
      if (k.includes('bash')) return '/usr/bin/bash'
      return p
    },
  }
  const def = await resolveShell(sub as never, undefined, new AbortController().signal)
  const discovered = await discoverShells(
    sub as never,
    undefined,
    ['CMD.EXE', 'pwsh.exe', 'missing.exe', '/bin/bash'],
    new AbortController().signal,
  )
  const foundPwsh = findShell(discovered, 'PWSH')
  emit(cid, 1, 'resolve_and_discover', {
    defPath: def.path,
    defArgs: def.args,
    discCount: discovered.length,
    discNames: discovered.map((s) => s.name),
    foundPwshArgs: foundPwsh?.args ?? [],
  })

  const boomSub = {
    ...sub,
    resolveExecutable: async (p: string) => {
      if (p === 'bad.exe') {
        const e = new Error('transport down')
        e.name = 'TransportError'
        throw e
      }
      return sub.resolveExecutable(p)
    },
  }
  let boomMsg = ''
  try {
    await discoverShells(boomSub as never, undefined, ['bad.exe'], new AbortController().signal)
  } catch (err) {
    boomMsg = (err as Error).message
  }
  emit(cid, 2, 'non_not_found_rethrows', { boomMsg })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_stream_follower_buffer_drain_and_abort'
  const frame: TerminalFrame = { type: 'output', sequence: 1, data: '终端' }
  const limit = Buffer.byteLength(JSON.stringify(frame), 'utf8')
  const f1 = new TerminalFollower(limit)
  const it1 = f1.read(new AbortController().signal)[Symbol.asyncIterator]()
  f1.push(frame)
  const r1 = await it1.next()
  f1.push(frame)
  f1.finish()
  f1.push({ type: 'output', sequence: 2, data: 'ignored' })
  f1.fail(new Error('late write failed'))
  const r2 = await it1.next()
  const r3 = await it1.next()
  emit(cid, 1, 'exact_limit_and_finish_drain', {
    activeAfterFinish: f1.active,
    r1Seq: r1.value?.type === 'output' ? r1.value.sequence : -1,
    r2Seq: r2.value?.type === 'output' ? r2.value.sequence : -1,
    r3Done: r3.done,
  })

  const f2 = new TerminalFollower(limit)
  f2.push(frame)
  f2.push(frame)
  let ovMsg = ''
  try {
    await f2.read(new AbortController().signal)[Symbol.asyncIterator]().next()
  } catch (err) {
    ovMsg = (err as Error).message
  }
  const f3 = new TerminalFollower(1000)
  f3.push(frame)
  const ab = new AbortController()
  ab.abort()
  const abRes = await f3.read(ab.signal)[Symbol.asyncIterator]().next()
  emit(cid, 2, 'overflow_and_preabort', {
    ovHasReconnect: ovMsg.includes('reconnect to recover'),
    abDone: abRes.done,
  })
  console.log(`CASE_PASS|${cid}`)
}

type FakeTimer = { id: number; fireAt: number; cb: () => void; cancelled: boolean }

async function case4(): Promise<void> {
  const cid = 'case_4_retention_holds_idle_retry_and_dispose'
  const origSetTimeout = globalThis.setTimeout
  const origClearTimeout = globalThis.clearTimeout
  const origPerf = globalThis.performance
  let now = 0
  let nextId = 1
  const timers: FakeTimer[] = []
  const advance = async (ms: number) => {
    const target = now + ms
    while (true) {
      let best: FakeTimer | undefined
      for (const t of timers) {
        if (!t.cancelled && t.fireAt <= target) {
          if (!best || t.fireAt < best.fireAt || (t.fireAt === best.fireAt && t.id < best.id)) {
            best = t
          }
        }
      }
      if (!best) break
      best.cancelled = true
      now = best.fireAt
      best.cb()
      await flush()
    }
    now = target
    await flush()
  }

  globalThis.setTimeout = ((cb: () => void, delay?: number) => {
    const d = Math.max(0, Number(delay ?? 0))
    const t: FakeTimer = { id: nextId++, fireAt: now + d, cb, cancelled: false }
    timers.push(t)
    return { id: t.id, unref: () => undefined } as unknown as ReturnType<typeof setTimeout>
  }) as typeof setTimeout
  globalThis.clearTimeout = ((handle: unknown) => {
    const id = (handle as { id?: number } | undefined)?.id ?? 0
    for (const t of timers) if (t.id === id) t.cancelled = true
  }) as typeof clearTimeout
  Object.defineProperty(globalThis, 'performance', {
    configurable: true,
    value: { now: () => now },
  })

  try {
    let inspects = 0
    let terms = 0
    let fails = 0
    let termRejectOnce = true
    const owner = new TerminalRetention(
      { unattendedTimeoutMs: 100, activityPollIntervalMs: 10, cleanupRetryMs: 20 },
      async () => { inspects += 1; return { state: 'idle', revision: 1 } },
      async () => {
        terms += 1
        if (termRejectOnce) { termRejectOnce = false; throw new Error('still alive') }
      },
      () => { fails += 1 },
    )
    const a = new AbortController()
    const b = new AbortController()
    const itA = owner.retain(a.signal)[Symbol.asyncIterator]()
    const itB = owner.retain(b.signal)[Symbol.asyncIterator]()
    const fA = await itA.next()
    await itB.next()
    a.abort()
    await advance(500)
    const inspectsWhileHeld = inspects
    b.abort()
    await advance(99)
    const termsAt99 = terms
    await advance(1)
    let rejCode = ''
    try {
      await owner.retain(new AbortController().signal)[Symbol.asyncIterator]().next()
    } catch (err) {
      rejCode = remoteErrorOf(err)?.code ?? ''
    }
    emit(cid, 1, 'holds_grace_and_closed_reject', {
      fAType: fA.value?.type,
      inspectsWhileHeld,
      termsAt99,
      termsAt100: terms,
      failsAfterFirst: fails,
      rejCode,
    })

    await advance(19)
    const termsBeforeRetry = terms
    await advance(1)
    const termsAfterRetry = terms
    await owner.dispose()
    const activeTimers = timers.filter((t) => !t.cancelled).length
    emit(cid, 2, 'retry_and_dispose', {
      termsBeforeRetry,
      termsAfterRetry,
      activeTimers,
    })
  } finally {
    globalThis.setTimeout = origSetTimeout
    globalThis.clearTimeout = origClearTimeout
    Object.defineProperty(globalThis, 'performance', { configurable: true, value: origPerf })
  }
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
