import type {
  AssistantMessage,
  AssistantStreamRecord,
  AssistantStreamRun,
  DeveloperMessage,
  ImageAttachmentAccess,
  ImageAttachmentAccessResolver,
  Message,
  MessageSource,
  ProjectedToolUpdates,
  RawStreamChunkType,
  SystemMessage,
  TimedStreamChunk,
  ToolResultMessage,
  ToolResultMessageInput,
  UserMessage,
} from '@deepseek-ai/dsh-llm'
import {
  assembleAssistantStream,
  AssistantStreamAccumulator,
  BlockAssembler,
  boundContextSummary,
  CONTEXT_SUMMARY_MAX_CHARS,
  createAssistantMessage,
  createSystemMessage,
  expandAssistantStream,
  joinAssistantStreamText,
  projectToolUpdates,
  requiredImageOffload,
} from '@deepseek-ai/dsh-llm'

const maxChars: number = CONTEXT_SUMMARY_MAX_CHARS
const bounded: string = boundContextSummary('x')
const sys: SystemMessage = createSystemMessage('')
const ast: AssistantMessage = createAssistantMessage({ content: [], source: { provider: 'p', model: 'm' } })
const asm = new BlockAssembler()
const acc = new AssistantStreamAccumulator()
const snap: readonly AssistantStreamRecord[] = acc.snapshot()
const expanded: readonly TimedStreamChunk[] = expandAssistantStream(snap)
const asm2: BlockAssembler = assembleAssistantStream(snap, asm)
const text: string = joinAssistantStreamText(snap)
const proj: ProjectedToolUpdates = projectToolUpdates([sys, ast], undefined, undefined)
const offload: number = requiredImageOffload([], { representation: 'base64' }, () => 0)

type _Assert<T> = T
export type _TypeChecks = [
  _Assert<Message>,
  _Assert<MessageSource>,
  _Assert<DeveloperMessage>,
  _Assert<UserMessage>,
  _Assert<ToolResultMessage>,
  _Assert<ToolResultMessageInput>,
  _Assert<ImageAttachmentAccess>,
  _Assert<ImageAttachmentAccessResolver>,
  _Assert<AssistantStreamRun>,
  _Assert<RawStreamChunkType>,
]

void [maxChars, bounded, expanded, asm2, text, proj, offload]
