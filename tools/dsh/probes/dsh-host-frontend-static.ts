// Differential probe for PLAN-272 (`@deepseek-ai/dsh-host-frontend-static`).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  apply,
  inject,
  name,
} from './rc/packages/host/frontend-static/src/index.ts'

function makeDist(): string {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-fss-probe-'))
  writeFileSync(join(dir, 'index.html'), '<!doctype html><html><head><title>App</title></head><body>ok</body></html>')
  writeFileSync(join(dir, 'app.js'), "console.log('hi')")
  writeFileSync(join(dir, 'blob.bin'), 'BIN')
  writeFileSync(join(dir, 'icon.svg'), '<svg/>')
  return dir
}

function makeHarness(distDir: string, admit: boolean) {
  let resource: any = null
  const ctx: any = {
    effect(fn: () => any) {
      return fn()
    },
    webServer: {
      registerFallback(entry: any) {
        resource = entry.resource
        return () => {}
      },
      renderIndex(html: string) {
        return `${html}<!--rendered-->`
      },
    },
    connection: {
      browserPeer: {},
      authorizeIndex(_req: Request, res: any) {
        if (!admit) {
          res.writeHead(401, { 'content-type': 'text/plain' })
          res.end('unauthorized')
        }
        return admit
      },
    },
  }
  apply(ctx, { distIndex: join(distDir, 'index.html') })
  return { resource }
}

async function case1(distDir: string) {
  const h = makeHarness(distDir, false)
  const r401 = await h.resource(new Request('http://127.0.0.1/'), undefined)
  const rPeer = await h.resource(new Request('http://127.0.0.1/'), {})
  const rHead = await h.resource(new Request('http://127.0.0.1/index.html', { method: 'HEAD' }), {})
  const peerBody = await rPeer.text()
  const headText = await rHead.text()
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_index_and_auth',
    step: 1,
    op: 'index_and_auth',
    name,
    injectCount: inject.length,
    unauthStatus: r401.status,
    peerStatus: rPeer.status,
    peerCt: rPeer.headers.get('content-type'),
    peerBody,
    headStatus: rHead.status,
    headHasBody: headText.length > 0,
  })}`)
  console.log('CASE_PASS|case_1_index_and_auth')
}

async function case2(distDir: string) {
  const h = makeHarness(distDir, true)
  const rJs = await h.resource(new Request('http://127.0.0.1/app.js'), undefined)
  const etag = rJs.headers.get('etag') ?? ''
  const r304 = await h.resource(new Request('http://127.0.0.1/app.js', { headers: { 'if-none-match': etag } }), undefined)
  const rBin = await h.resource(new Request('http://127.0.0.1/blob.bin'), undefined)
  const rSvg = await h.resource(new Request('http://127.0.0.1/icon.svg'), undefined)
  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_assets_mime_and_etag',
    step: 1,
    op: 'assets_mime_and_etag',
    jsStatus: rJs.status,
    jsCt: rJs.headers.get('content-type'),
    jsCc: rJs.headers.get('cache-control'),
    jsEtag: etag,
    match304Status: r304.status,
    binCt: rBin.headers.get('content-type'),
    svgCt: rSvg.headers.get('content-type'),
  })}`)
  console.log('CASE_PASS|case_2_assets_mime_and_etag')
}

async function case3(distDir: string) {
  const h = makeHarness(distDir, true)
  const rTrav = await h.resource(new Request('http://127.0.0.1/..%2f..%2fetc%2fpasswd'), undefined)
  const rMiss = await h.resource(new Request('http://127.0.0.1/missing.txt'), undefined)
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_traversal_and_miss',
    step: 1,
    op: 'traversal_and_miss',
    traversalStatus: rTrav.status,
    missStatus: rMiss.status,
  })}`)
  console.log('CASE_PASS|case_3_traversal_and_miss')
}

const distDir = makeDist()
try {
  await case1(distDir)
  await case2(distDir)
  await case3(distDir)
  console.log('ALL_SPEC_PASS|3')
} finally {
  rmSync(distDir, { recursive: true, force: true })
}
