import { apply, Config, inject, name } from './rc/packages/context/time-context/src/index.ts'
import { deriveBrowserTimeZoneContext, renderBrowserTimeZoneContext } from './rc/packages/context/time-context/src/request-zone.ts'

function emit(obj: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify(obj)}`)
}

function makeUserRpcMsg(rpcId: string, clientTimeZone: string): any {
  return {
    role: 'user',
    content: [],
    source: { kind: 'user', rpcId, clientTimeZone },
  }
}

async function main() {
  // case 1
  {
    let badZoneErr = ''
    try {
      deriveBrowserTimeZoneContext([makeUserRpcMsg('r2', '  ')])
    } catch (e: any) {
      badZoneErr = String(e?.message ?? e)
    }
    let badRefErr = ''
    try {
      const ctx: any = { sessionProjections: { register: async () => ({ stateOf: () => ({}) }) }, on: () => () => {} }
      await apply(ctx, Config({ refreshIntervalMs: -1 }))
    } catch (e: any) {
      badRefErr = String(e?.message ?? e)
    }
    emit({
      case: 'case_1_duration_and_zones',
      step: 1,
      op: 'duration_and_zones',
      name,
      missingText: renderBrowserTimeZoneContext(deriveBrowserTimeZoneContext([])),
      resolvedText: renderBrowserTimeZoneContext(deriveBrowserTimeZoneContext([makeUserRpcMsg('r1', 'UTC')])),
      badZoneErr,
      badRefErr,
    })
    console.log('CASE_PASS|case_1_duration_and_zones')
  }

  // case 2
  {
    let projDef: any
    const ctx: any = {
      sessionProjections: {
        register: async (def: any) => {
          projDef = def
          return { stateOf: () => def.init() }
        },
      },
      on: () => () => {},
    }
    await apply(ctx, Config({ timeZone: 'UTC' }))
    const s0 = projDef.init()
    const s1 = projDef.apply(s0, { type: 'turn/start', time: 1000, data: { turn: 1 } })
    const s2 = projDef.apply(s1, { type: 'user/message', time: 2000, data: makeUserRpcMsg('r1', 'UTC') })
    const s3 = projDef.apply(s2, { type: 'user/message', time: 3000, data: { source: { kind: name } } })
    const s4 = projDef.apply(s3, { type: 'turn/end', time: 4000 })
    emit({
      case: 'case_2_projection_fold',
      step: 1,
      op: 'projection_fold',
      lastMessageTime: s3.lastMessageTime,
      lastInjectionTime: s3.lastInjectionTime,
      lastTurnInjectionTime: s3.lastTurnInjectionTime,
      browserTurn: s3.browserTurn,
      browserTimeZones: s3.browserTimeZones,
      afterEndTurnInjIsNull: s4.lastTurnInjectionTime === null,
    })
    console.log('CASE_PASS|case_2_projection_fold')
  }

  // case 3
  {
    const origNow = Date.now
    Date.now = () => 1704067200000
    try {
      let projDef: any
      let onEvent = ''
      let onCb: any
      let onOpts: any
      let disposedCount = 0
      const projState: any = {
        lastMessageTime: 1703977139000,
        lastInjectionTime: null,
        lastTurnInjectionTime: null,
        browserTurn: 1,
        browserTimeZones: ['UTC'],
      }
      const ctx: any = {
        fiber: { assertActive() {} },
        sessionProjections: {
          register: async (def: any) => {
            projDef = def
            return { stateOf: () => projState }
          },
        },
        on(ev: string, cb: any, opts?: any) {
          onEvent = ev
          onCb = cb
          onOpts = opts
          return () => { disposedCount += 1 }
        },
      }
      const disposers: Array<() => void> = []
      const origOn = ctx.on
      ctx.on = (ev: string, cb: any, opts?: any) => {
        const d = origOn(ev, cb, opts)
        disposers.push(d)
        return d
      }
      await apply(ctx, Config({ timeZone: 'UTC', refreshIntervalMs: 600000 }))
      const payload = { agent: { session: { seq: 0 } }, turn: 1, step: 1, signal: new AbortController().signal }
      const r1 = await onCb(payload, async () => ({ kind: 'accept', messages: [] }))
      projState.lastInjectionTime = 1704067190000
      const r2 = await onCb(payload, async () => ({ kind: 'accept', messages: [] }))
      for (const d of disposers) d()
      emit({
        case: 'case_3_pre_step_injection_and_throttle',
        step: 1,
        op: 'pre_step_injection_and_throttle',
        inject: [...inject],
        projKey: projDef.key,
        projVer: projDef.stateVersion,
        onEvent,
        prepend: onOpts?.prepend,
        injectedLen: r1.messages.length,
        injectedText: r1.messages[0].content[0].text,
        throttledLen: r2.messages.length,
        disposedCount,
      })
      console.log('CASE_PASS|case_3_pre_step_injection_and_throttle')
    } finally {
      Date.now = origNow
    }
  }
  console.log('ALL_SPEC_PASS|3')
}

await main()
