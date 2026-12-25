import type { GenerateOptions, ImageAttachmentAccessResolver, Message, RequestMessage, StreamChunk } from './rc/packages/llm/llm/src/index.ts'
import type { ImageAttachmentRef, RequestImageAttachment } from './rc/packages/attachment/attachment/src/index.ts'
import type { DeepSeekLlmApiExtensionRequest, PreparedDeepSeekLlmApiExtensions } from './rc/packages/llm/deepseek-llm-api-extensions/src/index.ts'
import type { DeepSeekConnectionOptions } from './rc/packages/llm/llm-deepseek/src/types.ts'
import type { WireRequest } from './rc/packages/llm/llm-deepseek/src/wire-types.ts'
import {
  MESSAGES_FILES_BETA,
  MESSAGES_TOOL_CHANGES_BETA,
  messagesApiRoot,
} from './rc/packages/llm/llm-deepseek/src/messages-api.ts'
import { object, readReplay, replayState } from './rc/packages/llm/llm-deepseek/src/replay.ts'
import type { ReplayBlock } from './rc/packages/llm/llm-deepseek/src/replay.ts'
import { prepareRequestExtensions } from './rc/packages/llm/llm-deepseek/src/request-extensions.ts'
import { serialize } from './rc/packages/llm/llm-deepseek/src/serialize.ts'
import { parseSse } from './rc/packages/llm/llm-deepseek/src/sse.ts'
import { string, translate } from './rc/packages/llm/llm-deepseek/src/translate.ts'
import { providerError, providerErrorDetail } from './rc/packages/llm/llm-deepseek/src/transport.ts'

export function checkSignatures(
  opts: GenerateOptions<string>,
  conn: DeepSeekConnectionOptions,
  history: readonly RequestMessage[],
  images: ReadonlyMap<ImageAttachmentRef['attachmentId'], RequestImageAttachment>,
  access: ImageAttachmentAccessResolver,
  msg: Message,
  body: ReadableStream<BufferSource>,
  extBody: DeepSeekLlmApiExtensionRequest['body'],
  extOpts: Omit<DeepSeekLlmApiExtensionRequest, 'body'>,
  prep: (req: DeepSeekLlmApiExtensionRequest) => Promise<PreparedDeepSeekLlmApiExtensions>,
  rblocks: ReplayBlock[],
): void {
  const b1: string = MESSAGES_FILES_BETA
  const b2: string = MESSAGES_TOOL_CHANGES_BETA
  const root: string = messagesApiRoot('https://api.deepseek.com/anthropic')
  const d: string = providerErrorDetail({})
  const e = providerError({}, 500)
  const obj = object({})
  const rs = replayState('m', rblocks)
  const rr = readReplay(msg, 'm')
  const s: string = string('x')
  const w: WireRequest = serialize(opts, conn, history, images, access)
  const pe = prepareRequestExtensions(extBody, extOpts, prep, () => {}, () => {})
  const sse = parseSse(body, () => {})
  const tr: AsyncGenerator<StreamChunk> = translate(sse, 'm')
  void [b1, b2, root, d, e, obj, rs, rr, s, w, pe, tr]
}
