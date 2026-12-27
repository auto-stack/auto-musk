import type { Context } from './rc/vendor/cordis/src/index.ts'
import type { MessageSourceMap } from './rc/packages/llm/llm/src/index.ts'
import {
  apply,
  type CompletionDelivery,
  Config,
  inject,
  name,
} from './rc/packages/jobs/tool-jobs/src/index.ts'
import {
  jobDetail,
  publicJob,
  type PublicJobSnapshot,
  renderModelDelta,
  statusLine,
} from './rc/packages/jobs/tool-jobs/src/render.ts'

export const _name: string = name
export const _inject: readonly string[] = inject
export const _cfg = Config
export const _apply: (ctx: Context, config: Config) => void = apply
export type _Delivery = CompletionDelivery
export type _Snap = PublicJobSnapshot
export const _helpers = { jobDetail, publicJob, statusLine, renderModelDelta }
export type _AugmentedSource = MessageSourceMap['tool-jobs']
