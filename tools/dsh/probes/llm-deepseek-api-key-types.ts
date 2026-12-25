import {
  Config,
  apply,
  inject,
  name,
  plainOptions,
  resolveAdapterOptions,
} from './rc/packages/llm/llm-deepseek-api-key/src/index.ts'
import type {
  Options,
  ResolvedDeepSeekOptions,
} from './rc/packages/llm/llm-deepseek-api-key/src/index.ts'

export function checkSignatures(
  raw: Options,
  resolved: ResolvedDeepSeekOptions,
): void {
  const cfg = Config({})
  const plain = plainOptions(cfg)
  const opts = resolveAdapterOptions(plain)
  void [name, inject, apply, raw, resolved, opts]
}
