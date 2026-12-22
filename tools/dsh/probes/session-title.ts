import { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import SessionStore, { SessionId, SessionSeq } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import AgentRegistry from '@deepseek-ai/dsh-agent'
import SessionTitleService, {
  SessionTitleInvalidError,
  SessionTitleProviderId,
  fallbackSessionTitle,
  foldSessionTitle,
  normalizeSessionTitle,
  titleProjectionDefinition,
  truncateTitleUtf8,
} from '@deepseek-ai/dsh-session-title'

const CONFIG = {
  fallbackMaxWords: 5,
  fallbackMaxBytes: 40,
  maxTitleBytes: 80,
} as const

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

async function settle(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

function errName(e: unknown): string {
  return e instanceof Error ? e.name : 'non-error'
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_normalize_utf8_and_fold'
  let maxBytesErr = ''
  try {
    truncateTitleUtf8('title', 0)
  } catch (e) {
    maxBytesErr = e instanceof Error ? e.message : ''
  }
  let maxWordsErr = ''
  try {
    fallbackSessionTitle('title', 1.5, 10)
  } catch (e) {
    maxWordsErr = e instanceof Error ? e.message : ''
  }

  trace(c, 1, 'normalize_escape_and_utf8_caps', {
    cleaned: normalizeSessionTitle('\u001B]0;stolen\u0007\u001B[31m  Hello\t brave\nnew\u200B world  ', 80),
    unterminatedOsc: normalizeSessionTitle('keep\u001B]99;tail', 80),
    wordCap: fallbackSessionTitle('one two three four', 3, 80),
    cjkCap: fallbackSessionTitle('你好世界', 5, 7),
    emojiBytes: Buffer.byteLength(fallbackSessionTitle('😀😀', 5, 5), 'utf8'),
    maxBytesErr,
    maxWordsErr,
  })

  const empty = titleProjectionDefinition.init()
  const applied = titleProjectionDefinition.apply(empty, {
    type: 'session/title',
    seq: SessionSeq(2),
    time: 100,
    data: { title: 'Hello', messageSeqs: [SessionSeq(1)], source: { kind: 'fallback' } },
  } as never)
  const folded = foldSessionTitle([
    { type: 'session/title', seq: SessionSeq(1), time: 10, data: { title: 'First', messageSeqs: [SessionSeq(0)], source: { kind: 'fallback' } } },
    { type: 'session/title', seq: SessionSeq(3), time: 30, data: { title: 'Latest', messageSeqs: [], source: { kind: 'user' } } },
  ] as never)

  trace(c, 2, 'projection_and_fold', {
    initNull: empty === null,
    applied,
    foldTitle: folded?.title ?? '',
    foldSourceKind: folded?.source.kind ?? '',
    foldEventSeq: folded?.eventSeq ?? -1,
    foldFrozen: Object.isFrozen(folded),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_fallback_rename_and_refresh_unpin'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  await ctx.plugin(SessionTitleService, CONFIG)

  const session = ctx.sessions.create(SessionId('s-fb'))
  session.append('turn/start', { turn: 1 })
  const m1 = session.append('user/message', createUserMessage({
    content: [{ type: 'text', text: '  Build\nlog-backed session titles please  ' }],
    source: { kind: 'user' },
  }), { surfaceOp: 'append' })
  await settle()
  const fb = ctx.sessionTitle.get(session)

  let invalidName = ''
  try {
    ctx.sessionTitle.rename(session, '\u001B[31m   \u200B')
  } catch (e) {
    invalidName = errName(e)
  }
  const renamed = ctx.sessionTitle.rename(session, '  Pinned\nTitle  ')

  trace(c, 1, 'fallback_and_rename_pin', {
    fbTitle: fb?.title ?? '',
    fbSeqs: fb?.messageSeqs ?? [],
    fbKind: fb?.source.kind ?? '',
    m1Seq: m1.seq,
    invalidName,
    invalidMatchesClass: invalidName === SessionTitleInvalidError.name,
    renamedTitle: renamed.title,
    renamedKind: renamed.source.kind,
    renamedSeqs: renamed.messageSeqs,
  })

  const afterRenameMsg = session.append('user/message', createUserMessage({
    content: [{ type: 'text', text: 'Second prompt should stay pinned' }],
    source: { kind: 'user' },
  }), { surfaceOp: 'append' })
  await settle()
  const stillPinned = ctx.sessionTitle.get(session)
  const unpinned = await ctx.sessionTitle.refresh(session)

  trace(c, 2, 'pin_persists_until_refresh_unpin', {
    secondMsgSeq: afterRenameMsg.seq,
    stillPinnedTitle: stillPinned?.title ?? '',
    stillPinnedKind: stillPinned?.source.kind ?? '',
    unpinnedTitle: unpinned?.title ?? '',
    unpinnedKind: unpinned?.source.kind ?? '',
    unpinnedSeqs: unpinned?.messageSeqs ?? [],
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_provider_registration_and_validation'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  await ctx.plugin(SessionTitleService, CONFIG)

  const disp1 = ctx.sessionTitle.register({
    id: SessionTitleProviderId('prov-a'),
    automatic: 'all-prompts',
    async generate(req) {
      return {
        title: `Auto ${req.messages.length} msgs`,
        messageSeqs: req.messages.map(m => m.seq),
        model: { provider: 'mock', model: 'm1' },
      }
    },
  })
  let dupErr = ''
  try {
    ctx.sessionTitle.register({
      id: SessionTitleProviderId('prov-b'),
      automatic: 'first-prompt',
      async generate() { return { title: 'x', messageSeqs: [] } },
    })
  } catch (e) {
    dupErr = e instanceof Error ? e.message : ''
  }

  const session = ctx.sessions.create(SessionId('s-prov'))
  session.append('turn/start', { turn: 1 })
  const m1 = session.append('user/message', createUserMessage({
    content: [{ type: 'text', text: 'Alpha prompt' }],
    source: { kind: 'user' },
  }), { surfaceOp: 'append' })
  session.append('request/header', {
    header: {
      config: { provider: 'mock', model: 'm1' },
    },
    reason: 'initial',
  } as never)
  await settle()
  await settle()
  const accepted = ctx.sessionTitle.get(session)
  ctx.sessionTitle.rename(session, 'Pinned By User')
  session.append('user/message', createUserMessage({
    content: [{ type: 'text', text: 'Ignore while pinned' }],
    source: { kind: 'user' },
  }), { surfaceOp: 'append' })
  session.append('request/header', {
    header: {
      config: { provider: 'mock', model: 'm1' },
    },
    reason: 'retry',
  } as never)
  await settle()
  await settle()
  const stillPinned = ctx.sessionTitle.get(session)
  await disp1()

  trace(c, 1, 'provider_dup_and_auto_schedule', {
    dupErr,
    acceptedTitle: accepted?.title ?? '',
    acceptedKind: accepted?.source.kind ?? '',
    acceptedProvider: accepted?.source.kind === 'provider' ? accepted.source.provider : '',
    acceptedModel: accepted?.source.kind === 'provider' ? (accepted.source.model?.model ?? '') : '',
    acceptedSeqs: accepted?.messageSeqs ?? [],
    m1Seq: m1.seq,
    stillPinnedTitle: stillPinned?.title ?? '',
    stillPinnedKind: stillPinned?.source.kind ?? '',
  })

  const dispBad = ctx.sessionTitle.register({
    id: SessionTitleProviderId('prov-bad'),
    automatic: 'all-prompts',
    async generate(req) {
      const m2Seq = req.messages[1]?.seq ?? req.messages[0]!.seq
      return {
        title: 'Bad order',
        messageSeqs: [m2Seq, req.messages[0]!.seq],
      }
    },
  })
  session.append('user/message', createUserMessage({
    content: [{ type: 'text', text: 'Beta prompt' }],
    source: { kind: 'user' },
  }), { surfaceOp: 'append' })
  let badOrderMsg = ''
  try {
    await ctx.sessionTitle.refresh(session)
  } catch (e) {
    badOrderMsg = e instanceof Error ? e.message : ''
  }
  await dispBad()

  trace(c, 2, 'provider_rejects_out_of_order_seqs', {
    badOrderMsg,
    titleUnchanged: ctx.sessionTitle.get(session)?.title ?? '',
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_config_abort_and_disposal'
  let cfgErr = ''
  try {
    new SessionTitleService(new Context(), { fallbackMaxWords: 5, fallbackMaxBytes: 90, maxTitleBytes: 80 })
  } catch (e) {
    cfgErr = e instanceof Error ? e.message : ''
  }

  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  await ctx.plugin(SessionTitleService, CONFIG)

  const session = ctx.sessions.create(SessionId('s-abort'))
  session.append('turn/start', { turn: 1 })
  session.append('user/message', createUserMessage({
    content: [{ type: 'text', text: 'Abortable title prompt' }],
    source: { kind: 'user' },
  }), { surfaceOp: 'append' })

  const ac = new AbortController()
  ac.abort(new Error('caller cancelled'))
  let abortErr = ''
  try {
    await ctx.sessionTitle.refresh(session, ac.signal)
  } catch (e) {
    abortErr = e instanceof Error ? e.message : ''
  }

  trace(c, 1, 'config_and_pre_aborted_refresh', {
    cfgErr,
    abortErr,
  })

  const titleService = ctx.sessionTitle
  await ctx.fiber.dispose()
  let disposedErr = ''
  try {
    titleService.rename(session, 'After dispose')
  } catch (e) {
    disposedErr = e instanceof Error ? e.message : ''
  }
  trace(c, 2, 'service_disposed_rejects_rename', {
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
