declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import {
  Context,
  Service,
  Fiber,
  FiberState,
  RegistryService,
  Inject,
  EventsService,
  LoggerService,
  LoggerLevel,
  DisposableList,
  symbols,
  type Volatile,
  type VolatileSnapshot,
} from './rc/vendor/cordis/src/index.ts'

class DemoService extends Service<{ flag?: boolean }> {
  static provide = 'demo'

  ping(x: string): string {
    return `${this.name}:${x}`
  }

  cfgCheck() {
    return this[Service.resolveConfig]({ flag: false })
  }
}

const _ctx: Context = new Context()
const _reg: RegistryService = _ctx.registry
const _fib: Fiber = _ctx.fiber
const _ev: EventsService = _ctx.events
const _log: LoggerService = _ctx.logger
const _dl = new DisposableList()
const _st: FiberState = FiberState.ACTIVE
const _lv: LoggerLevel = LoggerLevel.INFO
const _sInit: symbol = Service.init
const _sSymInit: symbol = symbols.init

type _VolCheck = Volatile<{ ok: boolean }>
type _SnapCheck = VolatileSnapshot<Volatile<{ ok: boolean }>>
type _SubCheck = DemoService
type _InjCheck = typeof Inject

const _useAll = [_reg, _fib, _ev, _log, _dl, _st, _lv, _sInit, _sSymInit]
void _useAll
export type { _VolCheck, _SnapCheck, _SubCheck, _InjCheck }
