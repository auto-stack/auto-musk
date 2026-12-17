import { Context, Service } from '@deepseek-ai/cordis'
import Timer from '@deepseek-ai/cordis-plugin-timer'
import NodeConsoleExporter, { type LabelStyle } from '@deepseek-ai/cordis-plugin-logger-console'
import SharedConsoleExporter from './rc/vendor/logger-console/src/shared.ts'
import BrowserConsoleExporter from './rc/vendor/logger-console/src/browser.ts'

const ctx = new Context()
await ctx.plugin(Timer)

const _svc: Timer = ctx.timer
const _tDispose: () => void = ctx.timeout(() => {}, 10)
const _tPromise: Promise<void> = ctx.timeout(10)
const _iDispose: () => void = ctx.interval(() => {}, 10)
const _iIter: AsyncIterableIterator<void, string, void> = ctx.interval<string>(10)
const _thr = ctx.throttle((x: string) => x.length, 10, true)
_thr('a')
_thr.dispose()
const _deb = ctx.debounce((n: number) => n + 1, 10)
_deb(1)
_deb.dispose()

const _lbl: LabelStyle = { width: 8, margin: 1, align: 'right' }
const _cfg: SharedConsoleExporter.Config = { colors: 2, showTime: 'hh:mm:ss ', showDiff: true, label: _lbl }
ctx.plugin(NodeConsoleExporter, _cfg)
ctx.plugin(SharedConsoleExporter, { colors: false })
ctx.plugin(BrowserConsoleExporter, { showDiff: false })
const _expCheck: boolean = _svc instanceof Service

const _used = [_svc, _tDispose, _tPromise, _iDispose, _iIter, _expCheck]
void _used

export type { Timer, NodeConsoleExporter, SharedConsoleExporter, BrowserConsoleExporter }
