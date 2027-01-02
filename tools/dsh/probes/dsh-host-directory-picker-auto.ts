// Differential probe for PLAN-275 (`@deepseek-ai/dsh-host-directory-picker-auto`).
import { delimiter, join } from 'node:path'
import {
  BACKEND_PACKAGES,
  SURFACE_PACKAGES,
  apply,
  hasLinuxChooserBinary,
  inject,
  name,
  resolveDirectoryPickerBackend,
} from './rc/packages/host/directory-picker-auto/src/index.ts'

function case1() {
  const mk = (bindHost: string, allowsRemoteAuthorities: boolean, platform: NodeJS.Platform, ssh: boolean, env: Record<string, string | undefined>, linuxChooser: boolean) =>
    resolveDirectoryPickerBackend({ bindHost, allowsRemoteAuthorities, platform, ssh, env, linuxChooser })
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_resolve_matrix',
    step: 1,
    op: 'resolve_matrix',
    win: mk('127.0.0.1', false, 'win32', false, {}, false),
    mac: mk('::1', false, 'darwin', false, {}, false),
    nonloop: mk('0.0.0.0', false, 'win32', false, {}, false),
    remote: mk('127.0.0.1', true, 'darwin', false, {}, false),
    ssh: mk('127.0.0.1', false, 'darwin', true, {}, false),
    linuxOk: mk('127.0.0.1', false, 'linux', false, { DISPLAY: ':0' }, true),
    linuxBlank: mk('127.0.0.1', false, 'linux', false, { DISPLAY: '', WAYLAND_DISPLAY: '' }, true),
    linuxNoBin: mk('127.0.0.1', false, 'linux', false, { DISPLAY: ':0' }, false),
    freebsd: mk('127.0.0.1', false, 'freebsd', false, { DISPLAY: ':0' }, true),
  })}`)
  console.log('CASE_PASS|case_1_resolve_matrix')
}

function case2() {
  const target = join('/usr/bin', 'zenity')
  const found = hasLinuxChooserBinary(`${delimiter}/opt/bin${delimiter}${delimiter}/usr/bin`, c => c === target)
  const missing = hasLinuxChooserBinary(`/opt/bin${delimiter}/usr/bin`, () => false)
  const absent = hasLinuxChooserBinary(undefined, () => false)
  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_linux_chooser_probe',
    step: 1,
    op: 'linux_chooser_probe',
    found,
    missing,
    absent,
  })}`)
  console.log('CASE_PASS|case_2_linux_chooser_probe')
}

async function case3() {
  const mounted: string[] = []
  const removed: string[] = []
  const store: Record<string, any> = {}
  const effects: Array<() => any> = []
  const ctx: any = {
    get: () => undefined,
    webServer: { host: '127.0.0.1' },
    connection: { allowsRemoteAuthorities: false },
    loader: {
      store,
      async create(opts: { name: string }) {
        const id = `e${mounted.length}`
        mounted.push(opts.name)
        store[id] = {
          fiber: {
            async dispose() {},
            async await() {},
          },
        }
        return id
      },
      resolve: (id: string) => store[id],
      remove: (id: string) => { removed.push(id) },
    },
    async effect(fn: () => Promise<() => Promise<void>>) {
      const cleanup = await fn()
      effects.push(cleanup)
      return cleanup
    },
  }
  await apply(ctx)
  for (const fn of effects) await fn()
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_mount_and_constants',
    step: 1,
    op: 'mount_and_constants',
    name,
    injectCount: inject.length,
    backendNative: BACKEND_PACKAGES.native,
    backendBrowse: BACKEND_PACKAGES.browse,
    surfaceNative: SURFACE_PACKAGES.native,
    surfaceBrowse: SURFACE_PACKAGES.browse,
    mounted,
    removed,
  })}`)
  console.log('CASE_PASS|case_3_mount_and_constants')
}

case1()
case2()
await case3()
console.log('ALL_SPEC_PASS|3')
