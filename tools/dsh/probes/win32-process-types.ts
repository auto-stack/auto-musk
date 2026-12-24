import {
  ERROR_INSUFFICIENT_BUFFER,
  closeHandleChecked,
  drainPipe,
  isJobEmpty,
  pollProcessExit,
  probeCurrentTokenJobSupport,
  spawnCurrentTokenJobProcess,
  spawnInheritedJobProcess,
  spawnPipedProcess,
  terminateJob,
  waitForProcessExit,
} from './rc/packages/subprocess/win32-process/src/index.ts'
import type {
  CurrentTokenProcessBindings,
  CurrentTokenProcessSpawnOptions,
  CurrentTokenStdioFileDescriptors,
  NativePtr,
  SpawnedJobProcess,
  SpawnedPipedProcess,
  Win32ProcessBindings,
} from './rc/packages/subprocess/win32-process/src/index.ts'
import { buildCommandLine, quoteArg } from './rc/packages/subprocess/win32-process/src/process.ts'

export function checkSignatures(
  w32: Win32ProcessBindings,
  ct: CurrentTokenProcessBindings,
  ptr: NativePtr,
): void {
  const errCode: number = ERROR_INSUFFICIENT_BUFFER
  const q: string = quoteArg('a b')
  const cmd: string = buildCommandLine('a.exe', ['b'])
  const fds: CurrentTokenStdioFileDescriptors = { stdin: 4, stdout: 5, stderr: 6, control: 7 }
  const opts: CurrentTokenProcessSpawnOptions = {
    command: 'a.exe',
    applicationName: 'C:\\a.exe',
    args: [],
    cwd: 'C:\\w',
    env: {},
    stdio: fds,
  }
  const jp: SpawnedJobProcess = spawnCurrentTokenJobProcess(ct, opts)
  const ip: SpawnedJobProcess = spawnInheritedJobProcess(w32, { command: 'a.exe', args: [], cwd: 'C:\\w', token: ptr })
  const pp: SpawnedPipedProcess = spawnPipedProcess(w32, { command: 'a.exe', args: [], cwd: 'C:\\w', token: ptr })
  const dp: Promise<Buffer> = drainPipe(w32, ptr)
  const ec: number = waitForProcessExit(w32, ptr)
  const pe: number | undefined = pollProcessExit(w32, ptr)
  const em: boolean = isJobEmpty(w32, ptr)
  probeCurrentTokenJobSupport(ct)
  terminateJob(w32, ptr, 1)
  closeHandleChecked(w32, ptr, 'label')
  void [errCode, q, cmd, jp, ip, pp, dp, ec, pe, em]
}
