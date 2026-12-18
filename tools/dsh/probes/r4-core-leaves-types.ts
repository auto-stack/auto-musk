import type { Context } from '@deepseek-ai/cordis'
import { bytesToBase64, randomUUID, type Uuid } from '@deepseek-ai/dsh-util-crypto'
import {
  clampTimeout,
  deadline,
  idleWatchdog,
  MAX_TIMER_DELAY_MS,
  timeoutOf,
  TimeoutReason,
  type Deadline,
  type IdleWatchdog,
} from '@deepseek-ai/dsh-timeout'
import {
  AnonymousEntries,
  bindScopeParent,
  carrierKeyOf,
  createScope,
  isScopeCarrier,
  NamedEntries,
  scopeChainOf,
  ScopedLayers,
  scopeOf,
  scopeParentOf,
  scopeTarget,
  type Scope,
  type Scoped,
  type ScopeKey,
  type ScopeLayer,
  type ScopeParentBinding,
} from '@deepseek-ai/dsh-scope'
import DeepSeekLlmApiExtensionRegistry, {
  type DeepSeekLlmApiExtensionMap,
  type DeepSeekLlmApiExtensionProvider,
  type DeepSeekLlmApiExtensionRequest,
  type DeepSeekLlmApiJson,
  type PreparedDeepSeekLlmApiExtension,
  type PreparedDeepSeekLlmApiExtensions,
} from '@deepseek-ai/dsh-deepseek-llm-api-extensions'

declare module '@deepseek-ai/dsh-deepseek-llm-api-extensions/types' {
  interface DeepSeekLlmApiExtensionMap {
    probe_field: { readonly ok: boolean }
  }
}

const u: Uuid = randomUUID()
const b64: string = bytesToBase64(new Uint8Array([1, 2, 3]))
const ms: number = clampTimeout(undefined, 1000, MAX_TIMER_DELAY_MS)
const d: Deadline = deadline(undefined, ms, 'T')
const wd: IdleWatchdog = idleWatchdog(d.signal, 100, 'W')
const tr: TimeoutReason | undefined = timeoutOf(d.signal)

function scopeCheck(ctx: Context): Scope {
  const k1: ScopeKey = { id: 1 }
  const k2: ScopeKey = { id: 2 }
  const b: ScopeParentBinding = bindScopeParent(k2, k1)
  b.rebind(k1)
  const sc: Scope = createScope(ctx, k2, { parent: k1 })
  const car: Scoped<object> = scopeTarget({}, k2)
  const _ok: boolean = isScopeCarrier(car)
  const _pk: ScopeKey | undefined = carrierKeyOf(car) ?? scopeOf(sc.ctx) ?? scopeParentOf(k2)
  const _ch: ScopeKey[] = scopeChainOf(k2)
  const _ne = new NamedEntries<number>(() => new Error('dup'))
  const _ae = new AnonymousEntries<string>()
  const _sl = new ScopedLayers<ScopeLayer>(() => ({ isEmpty: () => true }), () => {})
  void [_ne, _ae, _sl, _ok, _pk, _ch]
  return sc
}

function extCheck(reg: DeepSeekLlmApiExtensionRegistry): void {
  const prov: DeepSeekLlmApiExtensionProvider<{ readonly ok: boolean }> = {
    prepare: (req: DeepSeekLlmApiExtensionRequest): PreparedDeepSeekLlmApiExtension<{ readonly ok: boolean }> => ({
      value: { ok: Boolean(req.body) },
    }),
  }
  const _d = reg.register('probe_field', prov)
  type _MapCheck = keyof DeepSeekLlmApiExtensionMap
  type _JsonCheck = DeepSeekLlmApiJson
  type _PrepCheck = PreparedDeepSeekLlmApiExtensions
  void _d
}

// Negative type checks
// @ts-expect-error randomUUID returns Uuid, not number
const _badUuid: number = randomUUID()
// @ts-expect-error ScopeKey cannot accept primitive string
const _badScopeKey: ScopeKey = 'not-an-object'
// @ts-expect-error unknown extension field name rejected by DeepSeekLlmApiExtensionMap
const _badExtField = (reg: DeepSeekLlmApiExtensionRegistry) => reg.register('unknown_field', { prepare: () => undefined })

void [u, b64, wd, tr, scopeCheck, extCheck, _badUuid, _badScopeKey, _badExtField]
