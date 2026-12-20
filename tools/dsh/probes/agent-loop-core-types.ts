import type { Context } from '@deepseek-ai/cordis'
import type { AgentEventDispatch, AssistantStreamFrame, InboxState } from '@deepseek-ai/dsh-agent'
import type { ContextSnapshotSection, StreamChunk } from '@deepseek-ai/dsh-llm'
import type { Session, SessionId, SessionSeq, UserMessage } from '@deepseek-ai/dsh-session'
import type { ProjectionDefinition } from '@deepseek-ai/dsh-session-projection'
import { DEFAULT_MAX_PARALLEL_TOOL_CALLS } from './rc/packages/core/agent-loop/src/constants.ts'
import { AssistantStreamAttempt } from './rc/packages/core/agent-loop/src/assistant-stream.ts'
import {
  RuntimeContextProjection,
  SystemPromptProjection,
  type SystemPromptCommit,
  type SystemPromptDecisionInput,
} from './rc/packages/core/agent-loop/src/runtime-context.ts'
import {
  inboxProjectionDefinition,
  inboxProjectionSchema,
  ReactLoopInbox,
} from './rc/packages/core/agent-loop/src/inbox.ts'

const _maxParallel: number = DEFAULT_MAX_PARALLEL_TOOL_CALLS
const _defCheck: ProjectionDefinition<'inbox', InboxState> = inboxProjectionDefinition
const _schemaCheck = inboxProjectionSchema

export function checkTypes(
  ctx: Context,
  session: Session,
  sessionId: SessionId,
  dispatch: AgentEventDispatch,
  emit: (frame: AssistantStreamFrame) => void,
  chunk: StreamChunk,
  sections: readonly ContextSnapshotSection[],
  input: SystemPromptDecisionInput,
  msg: UserMessage,
): void {
  const attempt = new AssistantStreamAttempt(sessionId, 1, () => 1, 1, 1, emit)
  attempt.start()
  attempt.push(chunk)
  attempt.settle('assistant/message', () => 0 as SessionSeq)
  const _ended: boolean = attempt.ended
  const _blocks = attempt.blocks()
  const _interrupted = attempt.interruptedBlocks()
  const _stream = attempt.stream
  const _finish = attempt.finish
  const _usage = attempt.usage
  const _replay = attempt.replayState

  const sp = new SystemPromptProjection(session)
  const _commits: SystemPromptCommit[] = sp.project('sys', input)
  const rc = new RuntimeContextProjection(ctx, session)
  const _rcMsg: UserMessage | undefined = rc.project(sections)

  const inbox = new ReactLoopInbox(() => ({ 'next-turn': [], 'next-step': [] }), session, dispatch)
  const _nt: readonly UserMessage[] = inbox.nextTurn
  const _ns: readonly UserMessage[] = inbox.nextStep
  const _hp: boolean = inbox.hasPending
  inbox.append('next-turn', msg)
  inbox.prepend('next-step', msg)
  const _rep: boolean = inbox.replace(msg.id, msg)
  const _rem: boolean = inbox.remove(msg.id)
  const _sp: UserMessage[] = inbox.splice('next-turn', 0, 0, [])
  const _cl: UserMessage[] = inbox.claim('next-turn', 1)
  inbox.clear()
  void _maxParallel
  void _defCheck
  void _schemaCheck
  void _ended
  void _blocks
  void _interrupted
  void _stream
  void _finish
  void _usage
  void _replay
  void _commits
  void _rcMsg
  void _nt
  void _ns
  void _hp
  void _rep
  void _rem
  void _sp
  void _cl
}
