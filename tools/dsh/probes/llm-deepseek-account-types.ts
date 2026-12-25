import {
  Config,
  apply,
  inject,
  name,
  plainAccountOptions,
  resolveAccountOptions,
} from './rc/packages/llm/llm-deepseek-account/src/index.ts'
import type {
  AccountOptions,
  ResolvedAccountOptions,
} from './rc/packages/llm/llm-deepseek-account/src/config.ts'

export function checkSignatures(
  raw: AccountOptions,
  resolved: ResolvedAccountOptions,
): void {
  const cfg = Config({})
  const plain = plainAccountOptions(cfg)
  const opts = resolveAccountOptions(plain)
  void [name, inject, apply, raw, resolved, opts]
}
