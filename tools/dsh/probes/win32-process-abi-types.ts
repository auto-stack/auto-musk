import type { Koffi } from './rc/packages/subprocess/win32-process/src/koffi.ts'
import { requireKoffi } from './rc/packages/subprocess/win32-process/src/koffi.ts'
import { WIN32_ERROR, Win32Error } from './rc/packages/subprocess/win32-process/src/errors.ts'
import type {
  CurrentTokenProcessBindings,
  NativePtr,
  ProcessInfoOutput,
  StartupInfoInput,
  Win32BindingContext,
  Win32ProcessBindings,
} from './rc/packages/subprocess/win32-process/src/ffi.ts'
import {
  extendWin32ProcessBindings,
  isNullPtr,
  loadWin32ProcessBindings,
} from './rc/packages/subprocess/win32-process/src/ffi.ts'
import type { InheritedControlStdio } from './rc/packages/subprocess/win32-process/src/control-stdio.ts'
import { inheritedControlStdio } from './rc/packages/subprocess/win32-process/src/control-stdio.ts'

export function checkSignatures(): void {
  const kf: Koffi = requireKoffi()
  const err = new Win32Error('Probe', 5, 'denied')
  const code: string = WIN32_ERROR
  const ptr: NativePtr = 1n as NativePtr
  const isN: boolean = isNullPtr(ptr)
  const si: StartupInfoInput = {
    cb: 104,
    dwFlags: 0,
    wShowWindow: 0,
    hStdInput: ptr,
    hStdOutput: ptr,
    hStdError: ptr,
  }
  const pi: ProcessInfoOutput = {
    hProcess: null,
    hThread: null,
    dwProcessId: 0,
    dwThreadId: 0,
  }
  const base: CurrentTokenProcessBindings = loadWin32ProcessBindings()
  const ext = extendWin32ProcessBindings((ctx: Win32BindingContext) => {
    void ctx.kernel32
    void ctx.advapi32
    void ctx.bind
    return { extra: () => true }
  })
  const w32: Win32ProcessBindings = base
  const stdio: InheritedControlStdio = {
    stdin: ptr,
    stdout: ptr,
    stderr: ptr,
    control: { fileDescriptor: 7, handle: ptr },
  }
  const buf: Buffer = inheritedControlStdio(w32, stdio)
  void [kf, err, code, isN, si, pi, ext, buf]
}
