import * as abi from './rc/packages/subprocess/win32-process/src/abi.ts'
import { WIN32_ERROR, Win32Error } from './rc/packages/subprocess/win32-process/src/errors.ts'
import { requireKoffi } from './rc/packages/subprocess/win32-process/src/koffi.ts'
import {
  allocProcessInfo,
  allocPtrSlot,
  allocStartupInfo,
  allocUint32,
  decodeProcessInfo,
  decodePtr,
  decodeUint32,
  encodeStartupInfo,
  errorText,
  extendWin32ProcessBindings,
  isNullPtr,
  loadWin32ProcessBindings,
  processInformationType,
  startupInfoType,
  throwLastError,
  throwWin32,
} from './rc/packages/subprocess/win32-process/src/ffi.ts'
import type { NativePtr, Win32ProcessBindings } from './rc/packages/subprocess/win32-process/src/ffi.ts'
import { inheritedControlStdio } from './rc/packages/subprocess/win32-process/src/control-stdio.ts'
import { HarnessError } from './rc/packages/util/error/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

const EXPECTED_BINDING_KEYS = [
  'closeHandle',
  'getLastError',
  'getFileType',
  'formatMessageW',
  'createPipe',
  'setHandleInformation',
  'createProcessAsUserW',
  'createProcessW',
  'readFile',
  'peekNamedPipe',
  'waitForSingleObject',
  'getExitCodeProcess',
  'createJobObjectW',
  'setInformationJobObject',
  'queryInformationJobObject',
  'assignProcessToJobObject',
  'resumeThread',
  'terminateProcess',
  'terminateJobObject',
  'getStdHandle',
  'uvGetOsfhandle',
]

function case1(): void {
  const id = 'case_1_v01_abi_constants_and_struct_sizes'
  emit(id, 1, 'abi_constants', {
    STARTF_USESTDHANDLES: abi.STARTF_USESTDHANDLES,
    STARTF_USESHOWWINDOW: abi.STARTF_USESHOWWINDOW,
    SW_HIDE: abi.SW_HIDE,
    HANDLE_FLAG_INHERIT: abi.HANDLE_FLAG_INHERIT,
    INFINITE: abi.INFINITE,
    WAIT_TIMEOUT: abi.WAIT_TIMEOUT,
    CREATE_SUSPENDED: abi.CREATE_SUSPENDED,
    CREATE_UNICODE_ENVIRONMENT: abi.CREATE_UNICODE_ENVIRONMENT,
    STD_INPUT_HANDLE: abi.STD_INPUT_HANDLE,
    STD_OUTPUT_HANDLE: abi.STD_OUTPUT_HANDLE,
    STD_ERROR_HANDLE: abi.STD_ERROR_HANDLE,
    FORMAT_MESSAGE_FROM_SYSTEM: abi.FORMAT_MESSAGE_FROM_SYSTEM,
    FORMAT_MESSAGE_IGNORE_INSERTS: abi.FORMAT_MESSAGE_IGNORE_INSERTS,
    ERROR_INSUFFICIENT_BUFFER: abi.ERROR_INSUFFICIENT_BUFFER,
    ERROR_BROKEN_PIPE: abi.ERROR_BROKEN_PIPE,
    ERROR_NO_DATA: abi.ERROR_NO_DATA,
    JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE: abi.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    JobObjectBasicAccountingInformation: abi.JobObjectBasicAccountingInformation,
    JobObjectExtendedLimitInformation: abi.JobObjectExtendedLimitInformation,
    JOBOBJECT_BASIC_ACCOUNTING_SIZE: abi.JOBOBJECT_BASIC_ACCOUNTING_SIZE,
    JOBOBJECT_BASIC_ACCOUNTING_ACTIVE_PROCESSES_OFFSET: abi.JOBOBJECT_BASIC_ACCOUNTING_ACTIVE_PROCESSES_OFFSET,
    JOBOBJECT_EXTENDED_LIMIT_SIZE: abi.JOBOBJECT_EXTENDED_LIMIT_SIZE,
    JOBOBJECT_EXTENDED_LIMIT_FLAGS_OFFSET: abi.JOBOBJECT_EXTENDED_LIMIT_FLAGS_OFFSET,
    STARTUPINFOW_SIZE: abi.STARTUPINFOW_SIZE,
    PROCESS_INFORMATION_SIZE: abi.PROCESS_INFORMATION_SIZE,
  })
  const kf1 = requireKoffi()
  const kf2 = requireKoffi()
  const si1 = startupInfoType()
  const si2 = startupInfoType()
  const pi1 = processInformationType()
  const pi2 = processInformationType()
  emit(id, 2, 'struct_sizes_and_cache', {
    koffi_same: kf1 === kf2,
    si_size: si1.size,
    pi_size: pi1.size,
    si_same: si1 === si2,
    pi_same: pi1 === pi2,
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_v02_errors_and_format_message'
  const eUndef = new Win32Error('CloseHandle', 6)
  const eEmpty = new Win32Error('CloseHandle', 6, '')
  const eDetail = new Win32Error('WriteFile', 112, 'disk full')
  emit(id, 1, 'win32_error_shapes', {
    code_const: WIN32_ERROR,
    undef_msg: eUndef.message,
    empty_msg: eEmpty.message,
    detail_msg: eDetail.message,
    name: eUndef.name,
    code: eUndef.code,
    api: eUndef.api,
    win32Code: eUndef.win32Code,
    is_harness: eUndef instanceof HarnessError,
    is_win32: eUndef instanceof Win32Error,
  })

  const api = {
    getLastError: () => 5,
    formatMessageW: (_flags: number, _source: null, idNum: number, _lang: number, buffer: Buffer) => {
      if (idNum === 5) {
        const text = '  access denied \r\n'
        buffer.write(text, 'utf16le')
        return text.length
      }
      return 0
    },
  } as unknown as Win32ProcessBindings

  let lastErrMsg = ''
  let lastErrCode = -1
  try {
    throwLastError(api, 'Probe')
  } catch (err) {
    const we = err as Win32Error
    lastErrMsg = we.message
    lastErrCode = we.win32Code
  }

  let explicitEmptyMsg = ''
  try {
    throwWin32(api, 'ReadFile', 999)
  } catch (err) {
    explicitEmptyMsg = (err as Win32Error).message
  }

  let explicitDetailMsg = ''
  try {
    throwWin32(api, 'ReadFile', 109, 'pipe closed')
  } catch (err) {
    explicitDetailMsg = (err as Win32Error).message
  }

  emit(id, 2, 'format_and_throw', {
    text_5: errorText(api, 5),
    text_999: errorText(api, 999),
    last_err_code: lastErrCode,
    last_err_msg: lastErrMsg,
    explicit_empty_msg: explicitEmptyMsg,
    explicit_detail_msg: explicitDetailMsg,
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_v03_ptr_slots_uint32_and_structs'
  const koffi = requireKoffi()
  const ptrSlot = allocPtrSlot()
  const initialPtr = decodePtr(ptrSlot)
  koffi.encode(ptrSlot, koffi.pointer('void'), 42n)
  const decodedPtr = decodePtr(ptrSlot)
  emit(id, 1, 'ptr_checks_and_slots', {
    null_is_null: isNullPtr(null),
    undef_is_null: isNullPtr(undefined),
    zero_is_null: isNullPtr(0n as NativePtr),
    one_is_null: isNullPtr(1n as NativePtr),
    forty_two_is_null: isNullPtr(42n as NativePtr),
    initial_decoded: initialPtr === null ? null : initialPtr.toString(),
    encoded_decoded: decodedPtr === null ? null : decodedPtr.toString(),
  })

  const u32Slot = allocUint32()
  const initialU32 = decodeUint32(u32Slot)
  koffi.encode(u32Slot, 'uint32', 305419896)
  const decodedU32 = decodeUint32(u32Slot)
  const si = allocStartupInfo()
  encodeStartupInfo(si, {
    cb: abi.STARTUPINFOW_SIZE,
    dwFlags: abi.STARTF_USESTDHANDLES | abi.STARTF_USESHOWWINDOW,
    wShowWindow: abi.SW_HIDE,
    hStdInput: 16n as NativePtr,
    hStdOutput: 32n as NativePtr,
    hStdError: 48n as NativePtr,
  })
  const pi = allocProcessInfo()
  const piDecoded = decodeProcessInfo(pi)
  emit(id, 2, 'uint32_and_structs', {
    initial_u32: initialU32,
    decoded_u32: decodedU32,
    pi_hProcess: piDecoded.hProcess === null ? null : piDecoded.hProcess.toString(),
    pi_hThread: piDecoded.hThread === null ? null : piDecoded.hThread.toString(),
    pi_pid: piDecoded.dwProcessId,
    pi_tid: piDecoded.dwThreadId,
  })
  console.log(`CASE_PASS|${id}`)
}

function case4(): void {
  const id = 'case_4_v04_control_stdio_and_extend_bindings'
  const fileTypes = new Map<string, number>([
    ['16', 2],
    ['32', 3],
    ['48', 1],
    [0x1122334455667788n.toString(), 3],
  ])
  const api = {
    getFileType: (handle: NativePtr) => fileTypes.get(handle.toString()) ?? 0,
  } as unknown as Win32ProcessBindings
  const buf = inheritedControlStdio(api, {
    stdin: 0x10n as NativePtr,
    stdout: 0x20n as NativePtr,
    stderr: 0x30n as NativePtr,
    control: { fileDescriptor: 7, handle: 0x1122334455667788n as NativePtr },
  })
  let nonPipeMsg = ''
  try {
    inheritedControlStdio(
      { getFileType: () => 2 } as unknown as Win32ProcessBindings,
      {
        stdin: 0x10n as NativePtr,
        stdout: 0x20n as NativePtr,
        stderr: 0x30n as NativePtr,
        control: { fileDescriptor: 7, handle: 0x40n as NativePtr },
      },
    )
  } catch (err) {
    nonPipeMsg = (err as Error).message
  }
  emit(id, 1, 'control_stdio_encoding', {
    buf_len: buf.length,
    buf_hex: buf.toString('hex'),
    non_pipe_msg: nonPipeMsg,
  })

  const base = loadWin32ProcessBindings()
  const baseAllFns = EXPECTED_BINDING_KEYS.every((k) => typeof (base as unknown as Record<string, unknown>)[k] === 'function')
  const extended = extendWin32ProcessBindings((_ctx) => ({ customProbeFn: () => 77 }))
  const extAllFns = EXPECTED_BINDING_KEYS.every((k) => typeof (extended as unknown as Record<string, unknown>)[k] === 'function')
  emit(id, 2, 'bindings_and_extend', {
    key_count: EXPECTED_BINDING_KEYS.length,
    base_all_fns: baseAllFns,
    ext_all_fns: extAllFns,
    custom_val: extended.customProbeFn(),
  })
  console.log(`CASE_PASS|${id}`)
}

function main(): void {
  case1()
  case2()
  case3()
  case4()
  console.log('ALL_SPEC_PASS|4')
}

main()
