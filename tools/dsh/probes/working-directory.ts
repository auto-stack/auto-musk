import { Context, Service } from '@deepseek-ai/cordis'
import { SESSION_FORMAT_VERSION, Session, SessionId } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import WorkingDirectoryService, { WorkingDirectoryError } from '@deepseek-ai/dsh-working-directory'
import type { Agent } from '@deepseek-ai/dsh-agent'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function normPosix(raw: string, cwd: string): string {
  const joined = raw.startsWith('/') ? raw : `${cwd}/${raw}`
  const parts: string[] = []
  for (const seg of joined.split('/')) {
    if (seg === '' || seg === '.') continue
    if (seg === '..') parts.pop()
    else parts.push(seg)
  }
  return `/${parts.join('/')}`
}

interface StubFsState {
  entries: Map<string, 'directory' | 'file'>
}

function mountStubFs(ctx: Context, state: StubFsState): void {
  class StubFs extends Service {
    constructor(c: Context) {
      super(c, 'fs')
    }
    async resolve(path: string, opts?: { cwd?: string }): Promise<string> {
      return normPosix(path, opts?.cwd ?? '/')
    }
    async stat(target: string): Promise<{ type: 'directory' | 'file' } | null> {
      const kind = state.entries.get(target)
      return kind === undefined ? null : { type: kind }
    }
    processPath(target: string): string {
      return target
    }
  }
  void ctx.plugin(StubFs)
}

function makeSession(id: string, cwd?: string): Session {
  const sid = SessionId(id)
  return Session.create(sid, undefined, {
    version: SESSION_FORMAT_VERSION,
    id: sid,
    createdAt: 0,
    isSeeded: false,
    ...(cwd === undefined ? {} : { cwd }),
  })
}

function makeAgent(session: Session, injectFn: (msg: unknown) => void, activeRef: { active: boolean }): Agent {
  return {
    session,
    ctx: {
      fiber: {
        assertActive() {
          if (!activeRef.active) throw new Error('fiber disposed')
        },
      },
    },
    inject: injectFn,
  } as unknown as Agent
}

function errInfo(err: unknown): { name: string; code: string; hasMsg: boolean } {
  const e = err as { name?: string; code?: string; message?: string }
  return {
    name: e.name ?? '',
    code: e.code ?? '',
    hasMsg: typeof e.message === 'string' && e.message.length > 0,
  }
}

async function mountCore(ctx: Context, fsState: StubFsState, defaultDirectory = '/fallback'): Promise<void> {
  mountStubFs(ctx, fsState)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SystemPrompt, { includeHarnessIdentity: false })
  await ctx.plugin(WorkingDirectoryService, { defaultDirectory })
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_defaults_validation_and_get'
  const err = new WorkingDirectoryError('missing', 'WORKING_DIRECTORY_NOT_FOUND', { cause: { id: 7 } })
  const cBad = new Context()
  let relRejected = false
  try {
    mountStubFs(cBad, { entries: new Map() })
    await cBad.plugin(SessionProjectionRegistry)
    await cBad.plugin(SystemPrompt, { includeHarnessIdentity: false })
    await cBad.plugin(WorkingDirectoryService, { defaultDirectory: 'relative/path' })
  } catch {
    relRejected = true
  }
  const hasSvcAfterBad = cBad.get('workingDirectory') !== undefined
  await cBad.fiber.dispose()
  trace(c, 1, 'error_and_config_validation', {
    name: err.name,
    code: err.code,
    causeId: (err.cause as { id: number }).id,
    relRejected,
    hasSvcAfterBad,
  })

  const ctx = new Context()
  await mountCore(ctx, { entries: new Map([['/proj', 'directory']]) }, '/fallback')
  const sWith = makeSession('wd-with', '/proj')
  const sWithout = makeSession('wd-without')
  sWith.append('working-directory/change', { cwd: '/moved' })
  const replayed = Session.create(sWith.id, sWith.snapshotEvents(), sWith.header)
  const wire = ctx.sessionProjections.viewCheckpoint(replayed, 'summary')
  trace(c, 2, 'get_and_replay', {
    withDir: ctx.workingDirectory.get(sWith),
    withoutDir: ctx.workingDirectory.get(sWithout),
    replayedDir: ctx.workingDirectory.get(replayed),
    wireVal: (wire.workingDirectory as { val?: string | null } | undefined)?.val ?? null,
    originCwd: sWith.header.cwd,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_set_serialize_and_notices'
  const fsState: StubFsState = {
    entries: new Map([
      ['/proj', 'directory'],
      ['/proj/sub', 'directory'],
      ['/proj/file.txt', 'file'],
      ['/proj/warned', 'directory'],
    ]),
  }
  const ctx = new Context()
  await mountCore(ctx, fsState, '/fallback')
  const notices: string[] = []
  const s = makeSession('wd-set', '/proj')
  const agent = makeAgent(s, (m) => {
    const msg = m as { source?: { kind?: string }; content?: Array<{ text?: string }> }
    notices.push(`${msg.source?.kind ?? ''}:${msg.content?.[0]?.text ?? ''}`)
  }, { active: true })
  const first = await ctx.workingDirectory.set(agent, 'sub')
  const noop = await ctx.workingDirectory.set(agent, '/proj/sub')
  const afterSet = ctx.workingDirectory.get(s)

  let emptyErr = { name: '', code: '', hasMsg: false }
  let fileErr = { name: '', code: '', hasMsg: false }
  try {
    await ctx.workingDirectory.set(agent, '')
  } catch (e) {
    emptyErr = errInfo(e)
  }
  try {
    await ctx.workingDirectory.set(agent, 'file.txt')
  } catch (e) {
    fileErr = errInfo(e)
  }
  trace(c, 1, 'set_relative_noop_and_errors', {
    first,
    noop,
    afterSet,
    noticeCount: notices.length,
    firstNotice: notices[0] ?? '',
    emptyErr,
    fileErr,
  })

  const warned: string[] = []
  const origWarn = ctx.logger.warn.bind(ctx.logger)
  ctx.logger.warn = (msg: string) => {
    warned.push(String(msg))
    return undefined as never
  }
  const badAgent = makeAgent(s, () => {
    throw new Error('queue full')
  }, { active: true })
  const committed = await ctx.workingDirectory.set(badAgent, '/proj/warned')
  ctx.logger.warn = origWarn
  trace(c, 2, 'notice_failure_warns_without_revert', {
    committed,
    currentAfterWarn: ctx.workingDirectory.get(s),
    warnCount: warned.length,
    warnHasCommitted: warned[0]?.includes('"/proj/warned"') ?? false,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_ensure_recovery_and_waterfall'
  const fsState: StubFsState = {
    entries: new Map([
      ['/proj', 'directory'],
      ['/proj/temp', 'directory'],
    ]),
  }
  const ctx = new Context()
  await mountCore(ctx, fsState, '/fallback')
  const notices: string[] = []
  const s = makeSession('wd-ensure', '/proj')
  const agent = makeAgent(s, (m) => {
    const msg = m as { content?: Array<{ text?: string }> }
    notices.push(msg.content?.[0]?.text ?? '')
  }, { active: true })

  const initial = await ctx.workingDirectory.ensure(agent)
  const initialEvents = s.snapshotEvents().filter(e => e.type === 'working-directory/change').length
  await ctx.workingDirectory.set(agent, '/proj/temp')
  fsState.entries.delete('/proj/temp')
  const recovered = await ctx.workingDirectory.ensure(agent)
  trace(c, 1, 'ensure_init_and_recovery', {
    initial,
    initialEvents,
    recovered,
    lastNotice: notices[notices.length - 1] ?? '',
  })

  fsState.entries.delete('/proj')
  let unavailErr = { name: '', code: '', hasMsg: false }
  try {
    await ctx.workingDirectory.ensure(agent)
  } catch (e) {
    unavailErr = errInfo(e)
  }
  fsState.entries.set('/proj', 'directory')
  fsState.entries.set('/proj/blocked', 'directory')
  ctx.on('working-directory/access', async (req, next) => {
    if (req.path === '/proj/blocked') throw new Error('denied by listener')
    return next()
  })
  let blockedRejected = false
  try {
    await ctx.workingDirectory.set(agent, '/proj/blocked')
  } catch {
    blockedRejected = true
  }
  trace(c, 2, 'unavailable_and_waterfall_reject', {
    unavailErr,
    blockedRejected,
    unchangedDir: ctx.workingDirectory.get(s),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_system_prompt_cancel_and_dispose'
  const fsState: StubFsState = {
    entries: new Map([
      ['/proj', 'directory'],
      ['/proj/gone', 'directory'],
    ]),
  }
  const ctx = new Context()
  await mountCore(ctx, fsState, '/fallback')
  const s = makeSession('wd-sp', '/proj')
  const activeRef = { active: true }
  const agent = makeAgent(s, () => {}, activeRef)
  await ctx.workingDirectory.set(agent, '/proj/gone')
  fsState.entries.delete('/proj/gone')

  const agentlessAsm = await ctx.systemPrompt.assemble()
  const agentlessText = agentlessAsm.contexts.find(e => e.name === 'working-directory:current')?.text ?? ''
  const asm = await ctx.systemPrompt.assemble({ agent })
  const wdCtx = asm.contexts.find(e => e.name === 'working-directory:current')
  trace(c, 1, 'assemble_recovery_and_context', {
    agentlessText,
    entryText: wdCtx?.text ?? '',
    entryInterpolate: wdCtx?.interpolate ?? true,
    dirAfterAssemble: ctx.workingDirectory.get(s),
  })

  const ac = new AbortController()
  ac.abort(new Error('cancelled'))
  let cancelRejected = false
  try {
    await ctx.workingDirectory.set(agent, '/proj', ac.signal)
  } catch {
    cancelRejected = true
  }
  activeRef.active = false
  let inactiveRejected = false
  try {
    await ctx.workingDirectory.set(agent, '/proj')
  } catch {
    inactiveRejected = true
  }
  const wd = ctx.workingDirectory
  await ctx.fiber.dispose()
  activeRef.active = true
  let disposedErr = { name: '', code: '', hasMsg: false }
  try {
    await wd.ensure(agent)
  } catch (e) {
    disposedErr = errInfo(e)
  }
  trace(c, 2, 'cancel_inactive_and_dispose', {
    cancelRejected,
    inactiveRejected,
    disposedErr,
  })
  console.log(`CASE_PASS|${c}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
