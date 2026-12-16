declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import { Context } from './rc/vendor/cordis/src/context.ts'
import { ReflectService, type Impl, type Property } from './rc/vendor/cordis/src/reflect.ts'
import { EventsService, isBailed, type EventOptions, type Hook } from './rc/vendor/cordis/src/events.ts'
import {
  LoggerLevel,
  Logger,
  LoggerService,
  defaultFormatters,
  c16,
  c256,
  type Message,
  type Exporter,
  type LoggerOptions,
} from './rc/vendor/cordis/src/logger.ts'

const root = new Context()
const okCtx: boolean = Context.is(root)
const sub = root.isolate('svc').intercept('logger', { level: LoggerLevel.INFO })
const symE: symbol = Context.effect
const symF: symbol = Context.filter
const symI: symbol = Context.isolate
const symN: symbol = Context.intercept

const propDef: Property = { type: 'service' }
const refl: ReflectService = root.reflect
const ev: EventsService = root.events
const bailed: boolean = isBailed(0)
const eOpts: EventOptions = { prepend: true, global: false }
const hookShape: Hook = { ctx: root, callback: () => {} }

const lg: LoggerService = root.logger
const namedLg: Logger = lg('typed')
const lvl: number = LoggerLevel.DEBUG
const code: number = Logger.code('typed', 2)
const msgShape: Message = { sn: 1, ts: 0, name: 'typed', type: 'info', level: lvl, args: ['hi'] }
const expShape: Exporter = { colors: 2, export: (_m: Message) => {} }
const lgOpts: LoggerOptions = { name: 'typed', level: lvl }
const formatted: string = Logger.format(expShape, msgShape)

let _implRef: Impl | undefined
let _unusedFmt = defaultFormatters.s('x', expShape, msgShape)
void [okCtx, sub, symE, symF, symI, symN, propDef, refl, ev, bailed, eOpts, hookShape, namedLg, code, lgOpts, formatted, c16, c256, _implRef, _unusedFmt]
