// Differential probe for PLAN-276 (`@deepseek-ai/dsh-host-directory-picker-native`).
import NativeDirectoryPicker, { pickNativeDirectory } from './rc/packages/host/directory-picker-native/src/index.ts'
import { pickWin32Directory } from './rc/packages/host/directory-picker-native/src/win32-dialog.ts'
import {
  FOS_FORCEFILESYSTEM,
  FOS_NOCHANGEDIR,
  FOS_PICKFOLDERS,
  HRESULT_CANCELLED,
  runFolderDialog,
} from './rc/packages/host/directory-picker-native/src/win32-dialog-logic.ts'

function makeBindings(showHr: number) {
  const log: string[] = []
  let flags = 0
  const bindings = {
    setThreadDpiAwareness() { log.push('dpi') },
    coInitializeSta() { log.push('init'); return 0 },
    coUninitialize() { log.push('uninit') },
    currentThreadId() { return 77 },
    pressAltForForeground() { log.push('alt') },
    createFolderDialog() {
      return {
        setOptions(o: number) { flags = o; return 0 },
        setTitle() { return 0 },
        show() { return showHr },
        resultPath() { return { hr: 0, path: 'C:\\ws\\demo' } },
        release() { log.push('release') },
      }
    },
  }
  return { bindings, log, getFlags: () => flags }
}

function case1() {
  const ok = makeBindings(0)
  const selected = runFolderDialog(ok.bindings, 'Pick Dir', () => { ok.log.push('showing') })
  const can = makeBindings(HRESULT_CANCELLED)
  const cancelled = runFolderDialog(can.bindings, 'Pick Dir', () => { can.log.push('showing') })
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_win32_dialog_logic',
    step: 1,
    op: 'win32_dialog_logic',
    hresultCancelled: HRESULT_CANCELLED,
    fosUnion: FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_NOCHANGEDIR,
    selected,
    cancelledIsNull: cancelled === null,
    flags: ok.getFlags(),
    order: ok.log,
  })}`)
  console.log('CASE_PASS|case_1_win32_dialog_logic')
}

async function case2() {
  const ac = new AbortController()
  let onMsg: ((m: any) => void) | null = null
  const p = pickWin32Directory(ac.signal, {
    spawnWorker() {
      return {
        on(ev: string, cb: any) {
          if (ev === 'message') onMsg = cb
        },
        unref() {},
        kill() {},
      }
    },
  })
  onMsg?.({ kind: 'done', path: 'C:\\picked' })
  const picked = await p

  const acAb = new AbortController()
  acAb.abort()
  let abortMsg = ''
  try {
    await pickWin32Directory(acAb.signal, {})
  } catch (e: any) {
    abortMsg = e?.message ?? String(e)
  }
  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_win32_dialog_worker_protocol',
    step: 1,
    op: 'win32_dialog_worker_protocol',
    picked,
    abortMsg,
  })}`)
  console.log('CASE_PASS|case_2_win32_dialog_worker_protocol')
}

async function case3() {
  const ctx: any = { reflect: { provide: () => {} }, effect: () => () => {} }
  const svc = new NativeDirectoryPicker(ctx)
  const cmds: string[] = []
  const ac = new AbortController()
  const linuxPath = await pickNativeDirectory(ac.signal, {
    platform: 'linux',
    async run(cmd) {
      cmds.push(cmd)
      if (cmd === 'zenity') {
        const err: any = new Error('not found')
        err.code = 'ENOENT'
        throw err
      }
      return { stdout: '/home/u/proj\r\n', stderr: '' }
    },
  })
  let unsupMsg = ''
  try {
    await pickNativeDirectory(ac.signal, { platform: 'aix' })
  } catch (e: any) {
    unsupMsg = e?.message ?? String(e)
  }
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_native_picker_linux_and_unsupported',
    step: 1,
    op: 'native_picker_linux_and_unsupported',
    kind: svc.capability().kind,
    cmds,
    linuxPath,
    unsupMsg,
  })}`)
  console.log('CASE_PASS|case_3_native_picker_linux_and_unsupported')
}

case1()
await case2()
await case3()
console.log('ALL_SPEC_PASS|3')
