import {
  closeHandleChecked,
  drainPipe,
  isJobEmpty,
  pollProcessExit,
  probeCurrentTokenJobSupport,
  spawnCurrentTokenJobProcess,
  spawnInheritedJobProcess,
  spawnPipedProcess,
  terminateJob,
} from './rc/packages/subprocess/win32-process/src/index.ts'
import { buildCommandLine, quoteArg, waitForProcessExit } from './rc/packages/subprocess/win32-process/src/process.ts'
import {
  CREATE_SUSPENDED,
  CREATE_UNICODE_ENVIRONMENT,
  ERROR_BROKEN_PIPE,
  ERROR_NO_DATA,
  JOBOBJECT_BASIC_ACCOUNTING_ACTIVE_PROCESSES_OFFSET,
  WAIT_TIMEOUT,
} from './rc/packages/subprocess/win32-process/src/abi.ts'
import { processInformationType, startupInfoType } from './rc/packages/subprocess/win32-process/src/ffi.ts'
import { requireKoffi } from './rc/packages/subprocess/win32-process/src/koffi.ts'
import type { NativePtr, CurrentTokenProcessBindings, Win32ProcessBindings } from './rc/packages/subprocess/win32-process/src/index.ts'
import type { Win32Error } from './rc/packages/subprocess/win32-process/src/errors.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function case1(): void {
  const id = 'case_1_v01_quote_and_command_line'
  const vectors = ['', 'a', 'a b', 'a"b', 'a\\b', 'a b\\', 'a b\\\\', 'a\\\\"b']
  const quoted = vectors.map((v) => quoteArg(v))
  emit(id, 1, 'quote_vectors', { quoted })
  emit(id, 2, 'build_command_line', {
    cmd_line: buildCommandLine('C:\\Program Files\\tool.exe', ['a b', 'c']),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_piped_spawn_drain_and_wait'
  const koffi = requireKoffi()
  const pvoid = koffi.pointer('void')

  // Success path
  let nextHandle = 10n
  const closedOk: string[] = []
  const okApi = {
    createPipe: (r: NativePtr, w: NativePtr) => {
      koffi.encode(r, pvoid, nextHandle++)
      koffi.encode(w, pvoid, nextHandle++)
      return 1
    },
    setHandleInformation: () => 1,
    createProcessAsUserW: (
      _tok: NativePtr, _app: null, _cmd: string, _pa: null, _ta: null, _inh: number,
      _flags: number, _env: null, _cwd: string, _si: NativePtr, pi: NativePtr,
    ) => {
      koffi.encode(pi, processInformationType(), {
        hProcess: 90n,
        hThread: 91n,
        dwProcessId: 4242,
        dwThreadId: 5252,
      })
      return 1
    },
    closeHandle: (h: NativePtr) => {
      closedOk.push(h.toString())
      return 1
    },
    terminateProcess: () => 1,
    getLastError: () => 0,
    formatMessageW: () => 0,
  } as unknown as Win32ProcessBindings
  const spawned = spawnPipedProcess(okApi, {
    command: 'tool.exe',
    args: ['a b'],
    cwd: 'C:\\work',
    token: 7n as NativePtr,
  })

  // Failure path: closes all 6 pipe handles
  let nextFail = 100n
  const closedFail: string[] = []
  const failApi = {
    createPipe: (r: NativePtr, w: NativePtr) => {
      koffi.encode(r, pvoid, nextFail++)
      koffi.encode(w, pvoid, nextFail++)
      return 1
    },
    setHandleInformation: () => 1,
    createProcessAsUserW: () => 0,
    closeHandle: (h: NativePtr) => {
      closedFail.push(h.toString())
      return 1
    },
    getLastError: () => 2,
    formatMessageW: () => 0,
  } as unknown as Win32ProcessBindings
  let failApiName = ''
  let failCode = -1
  try {
    spawnPipedProcess(failApi, {
      command: 'missing.exe',
      args: [],
      cwd: 'C:\\work',
      token: 7n as NativePtr,
    })
  } catch (err) {
    const we = err as Win32Error
    failApiName = we.api
    failCode = we.win32Code
  }
  emit(id, 1, 'spawn_piped_success_and_failure', {
    pid: spawned.pid,
    process: spawned.process.toString(),
    stdoutRead: spawned.stdoutRead.toString(),
    stderrRead: spawned.stderrRead.toString(),
    closed_ok: closedOk,
    fail_api: failApiName,
    fail_code: failCode,
    closed_fail: closedFail,
  })

  // Drain pipe: empty wait -> 1 chunk -> ERROR_BROKEN_PIPE
  let peekStep = 0
  let drainedClosed = ''
  const drainApi = {
    peekNamedPipe: (_h: NativePtr, _b: null, _s: number, _br: null, availSlot: NativePtr) => {
      peekStep += 1
      if (peekStep === 1) {
        koffi.encode(availSlot, 'uint32', 0)
        return 1
      }
      if (peekStep === 2) {
        koffi.encode(availSlot, 'uint32', 5)
        return 1
      }
      return 0
    },
    readFile: (_h: NativePtr, buf: Buffer, _n: number, readSlot: NativePtr) => {
      buf.write('hello', 'utf8')
      koffi.encode(readSlot, 'uint32', 5)
      return 1
    },
    getLastError: () => ERROR_BROKEN_PIPE,
    closeHandle: (h: NativePtr) => {
      drainedClosed = h.toString()
      return 1
    },
    formatMessageW: () => 0,
  } as unknown as Win32ProcessBindings
  const outBuf = await drainPipe(drainApi, 200n as NativePtr)

  // Drain pipe: ERROR_NO_DATA clean EOF
  let nodataClosed = ''
  const nodataApi = {
    peekNamedPipe: () => 0,
    getLastError: () => ERROR_NO_DATA,
    closeHandle: (h: NativePtr) => {
      nodataClosed = h.toString()
      return 1
    },
    formatMessageW: () => 0,
  } as unknown as Win32ProcessBindings
  const nodataBuf = await drainPipe(nodataApi, 201n as NativePtr)

  // waitForProcessExit
  let waitedClosed = ''
  const waitApi = {
    waitForSingleObject: () => 0,
    getExitCodeProcess: (_p: NativePtr, slot: NativePtr) => {
      koffi.encode(slot, 'uint32', 17)
      return 1
    },
    closeHandle: (h: NativePtr) => {
      waitedClosed = h.toString()
      return 1
    },
    getLastError: () => 0,
    formatMessageW: () => 0,
  } as unknown as Win32ProcessBindings
  const exitCode = waitForProcessExit(waitApi, 300n as NativePtr)

  emit(id, 2, 'drain_and_wait', {
    drained_text: outBuf.toString('utf8'),
    drained_closed: drainedClosed,
    peek_steps: peekStep,
    nodata_len: nodataBuf.length,
    nodata_closed: nodataClosed,
    exit_code: exitCode,
    waited_closed: waitedClosed,
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_v03_job_processes_control_and_env'
  const koffi = requireKoffi()
  let capturedFlags = 0
  let capturedEnvHex = ''
  let capturedCtrlHex = ''
  const inhEvents: string[] = []
  const lifeEvents: string[] = []
  const ctApi = {
    createJobObjectW: () => 50n,
    setInformationJobObject: () => 1,
    uvGetOsfhandle: (fd: number) => BigInt(100 + fd),
    getFileType: () => 3,
    setHandleInformation: (h: NativePtr, _m: number, flags: number) => {
      inhEvents.push(`${h.toString()}:${flags}`)
      return 1
    },
    createProcessW: (
      _app: string, _cmd: string, _pa: null, _ta: null, _inh: number,
      flags: number, env: Buffer, _cwd: string, siPtr: NativePtr, piPtr: NativePtr,
    ) => {
      capturedFlags = flags
      capturedEnvHex = env.toString('hex')
      const si = koffi.decode(siPtr, startupInfoType()) as { cbReserved2: number; lpReserved2: NativePtr }
      capturedCtrlHex = Buffer.from(koffi.decode(si.lpReserved2, 'uint8', si.cbReserved2) as number[]).toString('hex')
      lifeEvents.push('create')
      koffi.encode(piPtr, processInformationType(), { hProcess: 60n, hThread: 61n, dwProcessId: 1234, dwThreadId: 5678 })
      return 1
    },
    assignProcessToJobObject: () => {
      lifeEvents.push('assign')
      return 1
    },
    resumeThread: () => {
      lifeEvents.push('resume')
      return 0
    },
    closeHandle: (h: NativePtr) => {
      lifeEvents.push(`close:${h.toString()}`)
      return 1
    },
    getLastError: () => 0,
    formatMessageW: () => 0,
  } as unknown as CurrentTokenProcessBindings

  const ctRes = spawnCurrentTokenJobProcess(ctApi, {
    command: 'probe.exe',
    applicationName: 'C:\\resolved\\probe.exe',
    args: ['x y'],
    cwd: 'C:\\work',
    env: { b: '2', A: '1' },
    stdio: { stdin: 4, stdout: 5, stderr: 6, control: 7 },
  })
  emit(id, 1, 'current_token_job_spawn', {
    pid: ctRes.pid,
    process: ctRes.process.toString(),
    job: ctRes.job.toString(),
    expected_flags_ok: capturedFlags === (CREATE_SUSPENDED | CREATE_UNICODE_ENVIRONMENT),
    env_hex: capturedEnvHex,
    ctrl_hex: capturedCtrlHex,
    inh_events: inhEvents,
    life_events: lifeEvents,
  })

  let inhFlags = 0
  let inhCtrlLen = 0
  let probeClosed = ''
  const inhApi = {
    createJobObjectW: () => 70n,
    setInformationJobObject: () => 1,
    getStdHandle: (sel: number) => BigInt(200 - sel),
    uvGetOsfhandle: (fd: number) => BigInt(300 + fd),
    getFileType: () => 3,
    setHandleInformation: () => 1,
    createProcessAsUserW: (
      _tok: NativePtr, _app: null, _cmd: string, _pa: null, _ta: null, _inh: number,
      flags: number, _env: null, _cwd: string, siPtr: NativePtr, piPtr: NativePtr,
    ) => {
      inhFlags = flags
      const si = koffi.decode(siPtr, startupInfoType()) as { cbReserved2: number }
      inhCtrlLen = si.cbReserved2
      koffi.encode(piPtr, processInformationType(), { hProcess: 80n, hThread: 81n, dwProcessId: 2345, dwThreadId: 6789 })
      return 1
    },
    assignProcessToJobObject: () => 1,
    resumeThread: () => 0,
    closeHandle: (h: NativePtr) => {
      probeClosed = h.toString()
      return 1
    },
    getLastError: () => 0,
    formatMessageW: () => 0,
  } as unknown as CurrentTokenProcessBindings

  const inhRes = spawnInheritedJobProcess(inhApi, {
    command: 'child.exe',
    args: [],
    cwd: 'C:\\work',
    token: 9n as NativePtr,
    controlFileDescriptor: 7,
  })
  probeClosed = ''
  probeCurrentTokenJobSupport(inhApi)
  emit(id, 2, 'inherited_job_and_probe', {
    pid: inhRes.pid,
    flags_suspended: inhFlags === CREATE_SUSPENDED,
    ctrl_len: inhCtrlLen,
    probe_closed: probeClosed,
  })
  console.log(`CASE_PASS|${id}`)
}

function case4(): void {
  const id = 'case_4_v04_failure_cleanup_poll_and_job_ops'
  const koffi = requireKoffi()

  // 1. GetStdHandle error captured before Job close mutates lastError
  let lastErr1 = 5
  const api1 = {
    createJobObjectW: () => 11n,
    setInformationJobObject: () => 1,
    getStdHandle: () => 0n,
    closeHandle: () => {
      lastErr1 = 99
      return 1
    },
    getLastError: () => lastErr1,
    formatMessageW: () => 0,
  } as unknown as Win32ProcessBindings
  let err1Code = -1
  try {
    spawnInheritedJobProcess(api1, { command: 'x', args: [], cwd: 'C:\\w', token: 1n as NativePtr })
  } catch (err) {
    err1Code = (err as Win32Error).win32Code
  }

  // 2. CreateProcessAsUserW error captured before inherit restore mutates lastError
  let lastErr2 = 2
  const api2 = {
    createJobObjectW: () => 12n,
    setInformationJobObject: () => 1,
    getStdHandle: (sel: number) => BigInt(100 - sel),
    setHandleInformation: (_h: NativePtr, _m: number, flags: number) => {
      if (flags === 0) lastErr2 = 77
      return 1
    },
    createProcessAsUserW: () => 0,
    closeHandle: () => 1,
    getLastError: () => lastErr2,
    formatMessageW: () => 0,
  } as unknown as Win32ProcessBindings
  let err2Code = -1
  try {
    spawnInheritedJobProcess(api2, { command: 'x', args: [], cwd: 'C:\\w', token: 1n as NativePtr })
  } catch (err) {
    err2Code = (err as Win32Error).win32Code
  }

  // 3. AssignProcessToJobObject failure terminates & closes
  let terminated = false
  const assignClosed: string[] = []
  const api3 = {
    createJobObjectW: () => 13n,
    setInformationJobObject: () => 1,
    getStdHandle: (sel: number) => BigInt(100 - sel),
    setHandleInformation: () => 1,
    createProcessAsUserW: (
      _t: NativePtr, _a: null, _c: string, _pa: null, _ta: null, _i: number,
      _f: number, _e: null, _d: string, _s: NativePtr, pi: NativePtr,
    ) => {
      koffi.encode(pi, processInformationType(), { hProcess: 40n, hThread: 41n, dwProcessId: 99, dwThreadId: 100 })
      return 1
    },
    assignProcessToJobObject: () => 0,
    terminateProcess: () => {
      terminated = true
      return 1
    },
    closeHandle: (h: NativePtr) => {
      assignClosed.push(h.toString())
      return 1
    },
    getLastError: () => 5,
    formatMessageW: () => 0,
  } as unknown as Win32ProcessBindings
  let err3Api = ''
  let err3Code = -1
  try {
    spawnInheritedJobProcess(api3, { command: 'x', args: [], cwd: 'C:\\w', token: 1n as NativePtr })
  } catch (err) {
    const we = err as Win32Error
    err3Api = we.api
    err3Code = we.win32Code
  }

  // 4. ResumeThread failure closes thread/process/job
  const resumeClosed: string[] = []
  const api4 = {
    ...api3,
    assignProcessToJobObject: () => 1,
    resumeThread: () => 0xFFFFFFFF,
    closeHandle: (h: NativePtr) => {
      resumeClosed.push(h.toString())
      return 1
    },
    getLastError: () => 6,
  } as unknown as Win32ProcessBindings
  let err4Api = ''
  let err4Code = -1
  try {
    spawnInheritedJobProcess(api4, { command: 'x', args: [], cwd: 'C:\\w', token: 1n as NativePtr })
  } catch (err) {
    const we = err as Win32Error
    err4Api = we.api
    err4Code = we.win32Code
  }

  // 5. Invalid carrier handles rejected
  let badFdMsg = ''
  const api5 = {
    createJobObjectW: () => 14n,
    setInformationJobObject: () => 1,
    uvGetOsfhandle: () => 0xfffffffffffffffen,
    closeHandle: () => 1,
    getLastError: () => 0,
    formatMessageW: () => 0,
  } as unknown as CurrentTokenProcessBindings
  try {
    spawnCurrentTokenJobProcess(api5, {
      command: 'x',
      applicationName: 'C:\\x',
      args: [],
      cwd: 'C:\\w',
      env: {},
      stdio: { stdin: 4, stdout: 5, stderr: 6 },
    })
  } catch (err) {
    badFdMsg = (err as Error).message
  }

  emit(id, 1, 'failure_capture_and_cleanup', {
    err1_code: err1Code,
    err2_code: err2Code,
    err3_api: err3Api,
    err3_code: err3Code,
    terminated,
    assign_closed: assignClosed,
    err4_api: err4Api,
    err4_code: err4Code,
    resume_closed: resumeClosed,
    bad_fd_msg: badFdMsg,
  })

  // Lifecycle ops: pollProcessExit, isJobEmpty, terminateJob, closeHandleChecked
  const opsApi = {
    waitForSingleObject: (h: NativePtr) => (h === 1n ? WAIT_TIMEOUT : 0),
    getExitCodeProcess: (_h: NativePtr, slot: NativePtr) => {
      koffi.encode(slot, 'uint32', 42)
      return 1
    },
    queryInformationJobObject: (j: NativePtr, _cls: number, info: Buffer) => {
      info.writeUInt32LE(j === 2n ? 0 : 2, JOBOBJECT_BASIC_ACCOUNTING_ACTIVE_PROCESSES_OFFSET)
      return 1
    },
    terminateJobObject: (j: NativePtr) => (j === 2n ? 1 : 0),
    closeHandle: (h: NativePtr) => (h === 2n ? 1 : 0),
    getLastError: () => 6,
    formatMessageW: () => 0,
  } as unknown as Win32ProcessBindings

  const pollTimeout = pollProcessExit(opsApi, 1n as NativePtr)
  const pollDone = pollProcessExit(opsApi, 2n as NativePtr)
  const emptyTrue = isJobEmpty(opsApi, 2n as NativePtr)
  const emptyFalse = isJobEmpty(opsApi, 3n as NativePtr)
  terminateJob(opsApi, 2n as NativePtr, 9)
  closeHandleChecked(opsApi, 2n as NativePtr, 'ok-label')
  let closeErrMsg = ''
  try {
    closeHandleChecked(opsApi, 3n as NativePtr, 'bad-label')
  } catch (err) {
    closeErrMsg = (err as Win32Error).message
  }

  emit(id, 2, 'poll_job_and_close_ops', {
    poll_timeout: pollTimeout ?? null,
    poll_done: pollDone ?? null,
    empty_true: emptyTrue,
    empty_false: emptyFalse,
    close_err_msg: closeErrMsg,
  })
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  case1()
  await case2()
  case3()
  case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
