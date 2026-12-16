declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import type { Awaitable } from './rc/vendor/cosmokit/src/index.ts'
import { Context } from './rc/vendor/cordis/src/context.ts'
import {
  FiberState,
  CordisError,
  ValidationError,
  resolveConfig,
  type EffectMeta,
  type Fiber,
} from './rc/vendor/cordis/src/fiber.ts'
import {
  Inject,
  RegistryService,
  type Plugin,
} from './rc/vendor/cordis/src/registry.ts'

const root = new Context()
const reg: RegistryService = root.registry
const resolvedInj = Inject.resolve(['db'])
const initState: FiberState = FiberState.PENDING
const err = new CordisError('INACTIVE_EFFECT')
const valErr = new ValidationError([{ message: 'bad' }])

const fib: Fiber = reg.plugin((_owner: Context, cfg: { count: number }) => {
  void cfg.count
}, { count: 1 })
const st: FiberState = fib.state
const effects: EffectMeta[] = fib.getEffects()
const rawCfg: unknown = fib.rawConfig
const effCfg: unknown = fib.effectiveConfig
const resolvedCfg: unknown = resolveConfig(fib.runtime!, { ok: true })
const updTask: Awaitable<void> = fib.update({ count: 2 })
const plgShape: Plugin<{ count: number }> = (_c, cfg) => { void cfg.count }

void [initState, err, valErr, st, effects, rawCfg, effCfg, resolvedCfg, updTask, plgShape, resolvedInj]
