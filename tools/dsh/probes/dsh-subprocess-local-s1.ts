// Behavioral trace probe for PLAN-256 (`@deepseek-ai/dsh-subprocess-local` Slice 1/2).
import { LinuxScopeSelector } from './rc/packages/subprocess/subprocess-local/src/linux-scope-selector.ts'
import { controlEnvironment, controlPipe } from './rc/packages/subprocess/subprocess-local/src/control-spawn.ts'
import { OutputCollector } from './rc/packages/subprocess/subprocess-local/src/output.ts'
import {
  isWindowsTerminateRequest,
  parseWindowsRunnerResult,
  parseWindowsStartRequest,
  serializeRunnerError,
} from './rc/packages/subprocess/subprocess-local/src/runner-protocol.ts'
import { createWindowsProcessInspector, windowsProcessTree } from './rc/packages/subprocess/subprocess-local/src/windows-inspector.ts'
import { waitWithAbort } from './rc/packages/subprocess/subprocess-local/src/managed-owner.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function main(): Promise<void> {
  // Case 1: LinuxScopeSelector state machine transitions
  let listener: string | undefined = 'l1'
  let launcher: string | undefined = 's1'
  let confirmed = true
  let probeVal: Record<string, unknown> | undefined = { literalArgv: true }
  const sel = new LinuxScopeSelector({
    probe: () => probeVal as never,
    managerListener: () => listener,
    confirmManager: () => confirmed,
    launcherIdentity: () => launcher,
  })
  const d1 = sel.select()
  const d2 = sel.select()
  confirmed = false
  const d3 = sel.select()
  confirmed = true
  probeVal = undefined
  launcher = 's2'
  const d4 = sel.select()
  const d5 = sel.select()
  listener = 'l2'
  probeVal = { literalArgv: true }
  const d6 = sel.select()
  emit('case_1_scope_selector', 1, 'transitions_a', {
    r1: d1.reason,
    p1: d1.probe,
    r2: d2.reason,
    r3: d3.reason,
  })
  emit('case_1_scope_selector', 2, 'transitions_b', {
    r4: d4.reason,
    p4: d4.probe,
    r5: d5.reason,
    r6: d6.reason,
    p6: d6.probe,
  })
  console.log('CASE_PASS|case_1_scope_selector')

  // Case 2: control-spawn + runner-protocol strict validators
  const stamped = controlEnvironment({ FOO: '1' }, 'pipe')
  let reservedRejected = false
  try { controlEnvironment({ dsh_subprocess_control: 'x' }, 'pipe') } catch { reservedRejected = true }
  const pipe = controlPipe({ stdio: [null, null, null, 'ctrl'] as never }, 'pipe')
  const startOk = parseWindowsStartRequest({ type: 'start', cwd: '/tmp', env: { A: '1' }, control: 'pipe' })
  let startExtraRejected = false
  try { parseWindowsStartRequest({ type: 'start', cwd: '/tmp', env: {}, extra: 1 }) } catch { startExtraRejected = true }
  const termOk = isWindowsTerminateRequest({ type: 'terminate' })
  const termBad = isWindowsTerminateRequest({ type: 'terminate', extra: true })
  const resExit = parseWindowsRunnerResult({ type: 'target-exit', exitCode: 7 })
  let resBadCode = false
  try { parseWindowsRunnerResult({ type: 'target-exit', exitCode: -1 }) } catch { resBadCode = true }
  const serErr = serializeRunnerError(Object.assign(new Error('boom'), { code: 'ENOENT' }))
  emit('case_2_control_and_protocol', 1, 'control', {
    hasControlEnv: stamped.DSH_SUBPROCESS_CONTROL === 'pipe',
    reservedRejected,
    pipeVal: pipe,
  })
  emit('case_2_control_and_protocol', 2, 'protocol', {
    startCtrl: startOk.control,
    startExtraRejected,
    termOk,
    termBad,
    exitCode: resExit.type === 'target-exit' ? resExit.exitCode : -1,
    resBadCode,
    errCode: serErr.code,
  })
  console.log('CASE_PASS|case_2_control_and_protocol')

  // Case 3: OutputCollector tail window + windowsProcessTree & WindowsProcessInspector
  const col = new OutputCollector(6, 'stdout', undefined)
  col.push(Buffer.from('abcd'))
  col.push(Buffer.from('efgh'))
  const rLossy = col.readFrom(0)
  const rTail = col.readFrom(6)
  const snap = col.snapshot()
  const snapLenBefore = snap.bytes.length
  const fin = col.finalize()
  col.push(Buffer.from('zz'))
  const snapLenAfter = snap.bytes.length
  let waitRejected = false
  try { await waitWithAbort(Promise.reject(new Error('wait-boom')), new AbortController().signal) } catch (e) {
    waitRejected = String(e).includes('wait-boom')
  }
  const tree = windowsProcessTree(
    [
      { pid: 10, parentPid: 1 },
      { pid: 20, parentPid: 10 },
      { pid: 30, parentPid: 10 },
      { pid: 40, parentPid: 20 },
    ],
    10,
    pid => (pid === 30 ? undefined : `t-${pid}`),
  )
  const signals: Array<[number, boolean]> = []
  const insp = createWindowsProcessInspector({
    snapshot: () => [{ pid: 10, parentPid: 1 }],
    processState: pid => (pid === 10 ? { started: 't-10', active: true } : undefined),
    taskkill: (pid, force) => { signals.push([pid, force]) },
  })
  const aliveMatch = insp.isAlive({ pid: 10, started: 't-10' })
  const aliveMismatch = insp.isAlive({ pid: 10, started: 'other' })
  insp.signalGroup(10, 'SIGKILL')
  emit('case_3_output_and_win_inspector', 1, 'output', {
    lossyFlag: rLossy.lossy,
    lossyText: rLossy.text,
    lossyNext: rLossy.nextOffset,
    tailFlag: rTail.lossy,
    tailText: rTail.text,
    totalBytes: snap.totalBytes,
    snapImmutable: snapLenBefore === snapLenAfter,
    finText: fin.text,
    finTruncated: fin.truncated,
    waitRejected,
  })
  emit('case_3_output_and_win_inspector', 2, 'win_inspector', {
    treePids: tree.map(n => n.pid),
    aliveMatch,
    aliveMismatch,
    killedPid: signals[0]?.[0],
    killedForce: signals[0]?.[1],
  })
  console.log('CASE_PASS|case_3_output_and_win_inspector')
}

await main()
console.log('ALL_SPEC_PASS|3')
