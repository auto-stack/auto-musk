// Differential probe for PLAN-273 (`@deepseek-ai/dsh-host-product-telemetry-otel`).
import ProductTelemetry, { Config } from './rc/packages/host/product-telemetry-otel/src/index.ts'

function makeCtx() {
  const st: {
    opts: any
    serviceKey: string
    emitted: any[]
    warnings: any[]
    shutdownCalls: number
    effects: Array<() => any>
  } = {
    opts: null,
    serviceKey: '',
    emitted: [],
    warnings: [],
    shutdownCalls: 0,
    effects: [],
  }
  const ctx: any = {
    provide: () => {},
    reflect: { provide: (name: string) => { st.serviceKey = name } },
    effect(fn: () => any) {
      const cleanup = fn()
      st.effects.push(cleanup)
      return () => {}
    },
    logger: {
      warn: (msg: any) => { st.warnings.push(msg) },
    },
    otel: {
      createEventReporter(opts: any) {
        st.opts = opts
        return {
          emit: (rec: any) => { st.emitted.push(rec) },
          async shutdown() { st.shutdownCalls += 1 },
        }
      },
    },
  }
  return { ctx, st }
}

function makeCfg(endpoint: string, channel: string, compression: 'none' | 'gzip' | undefined, maxExportBatchSize: number, maxQueueSize: number) {
  return Config({
    endpoint,
    channel,
    serviceName: 'musk-test',
    serviceVersion: '1.0.0',
    ...(compression === undefined ? {} : { compression }),
    maxExportBatchSize,
    maxQueueSize,
    scheduledDelayMillis: 30000,
    timeoutMillis: 15000,
    exportTimeoutMillis: 20000,
    shutdownTimeoutMillis: 21000,
  })
}

function tryCreate(cfg: any): string {
  const { ctx } = makeCtx()
  try {
    new ProductTelemetry(ctx, cfg)
    return ''
  } catch (e: any) {
    return e?.message ?? String(e)
  }
}

async function case1() {
  const { ctx, st } = makeCtx()
  const cfg = makeCfg('https://dsh-otel-collector.deepseeksvc.com/v1/logs', 'dsh_otel_report', 'gzip', 512, 2048)
  const svc = new ProductTelemetry(ctx, cfg)
  svc.emit({ eventName: 'test.event' } as any)
  for (const fn of st.effects) await fn()
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_reporter_config_and_emit',
    step: 1,
    op: 'reporter_config_and_emit',
    serviceKey: st.serviceKey,
    injectCount: ProductTelemetry.inject.length,
    url: st.opts.exporter.url,
    xChannel: st.opts.exporter.headers['x-channel'],
    compression: st.opts.exporter.compression,
    serviceName: st.opts.resourceAttributes['service.name'],
    scopeName: st.opts.scope.name,
    maxBatch: st.opts.processor.maxExportBatchSize,
    maxQueue: st.opts.processor.maxQueueSize,
    emitCount: st.emitted.length,
    shutdownCalls: st.shutdownCalls,
  })}`)
  console.log('CASE_PASS|case_1_reporter_config_and_emit')
}

async function case2() {
  const hNone = makeCtx()
  new ProductTelemetry(hNone.ctx, makeCfg('http://127.0.0.1:4318/v1/logs', 'c1', 'none', 10, 20))
  for (const fn of hNone.st.effects) await fn()

  const hUndef = makeCtx()
  new ProductTelemetry(hUndef.ctx, makeCfg('http://127.0.0.1:4318/v1/logs', 'c2', undefined, 10, 20))
  for (const fn of hUndef.st.effects) await fn()

  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_compression_variants',
    step: 1,
    op: 'compression_variants',
    noneVal: hNone.st.opts.exporter.compression,
    undefHasKey: 'compression' in hUndef.st.opts.exporter,
  })}`)
  console.log('CASE_PASS|case_2_compression_variants')
}

async function case3() {
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_validation_errors',
    step: 1,
    op: 'validation_errors',
    badUrl: tryCreate(makeCfg('broken', 'ok', undefined, 10, 20)),
    badHdr: tryCreate(makeCfg('http://collector.test/v1/logs', 'bad\nchannel', undefined, 10, 20)),
    nonAscii: tryCreate(makeCfg('http://collector.test/v1/logs', '中文', undefined, 10, 20)),
    ftp: tryCreate(makeCfg('ftp://collector.test/logs', 'ok', undefined, 10, 20)),
    batch: tryCreate(makeCfg('http://collector.test/v1/logs', 'ok', undefined, 20, 10)),
  })}`)
  console.log('CASE_PASS|case_3_validation_errors')
}

await case1()
await case2()
await case3()
console.log('ALL_SPEC_PASS|3')
