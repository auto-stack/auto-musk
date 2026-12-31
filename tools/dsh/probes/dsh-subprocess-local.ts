// Behavioral trace probe for PLAN-257 (`@deepseek-ai/dsh-subprocess-local` Slice 2/2).
import { linuxProcessGroupLiveMember, parseProcStat } from './rc/packages/subprocess/subprocess-local/src/process-inspector.ts'
import { childEnv, validateSubprocessSpec } from './rc/packages/subprocess/subprocess-local/src/spawn.ts'
import {
  consumeRunnerSelection,
  parseRunnerTargetArgv,
  resolveWindowsExecutable,
  runnerStdio,
} from './rc/packages/subprocess/subprocess-local/src/runner-launch.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function main(): Promise<void> {
  // Case 1: parseProcStat (including spaces/parens in comm) & linuxProcessGroupLiveMember
  const stat = parseProcStat('42 (my (weird) proc) S 1 42 42 0 -1 4194304 100 0 0 0 1 2 0 0 20 0 1 0 123456 0 0')
  const badStat = parseProcStat('not-a-stat-line')
  const livePid = linuxProcessGroupLiveMember(42, undefined, {
    readDir: () => ['42', 'abc', '99'],
    readFile: (p: string) => {
      if (p === '/proc/42/stat') return '42 (a) Z 1 42 42 0 -1 0 0 0 0 0 0 0 0 0 20 0 1 0 100 0 0'
      if (p === '/proc/99/stat') return '99 (b) S 42 42 42 0 -1 0 0 0 0 0 0 0 0 0 20 0 1 0 101 0 0'
      throw new Error('ENOENT')
    },
    readLink: () => '',
    open: () => 0,
    read: () => 0,
    close: () => {},
    stat: () => undefined,
    kill: () => {},
  } as never)
  emit('case_1_proc_inspector', 1, 'parse_stat', {
    pid: stat?.pid,
    pgrp: stat?.pgrp,
    state: stat?.state,
    started: stat?.started,
    badIsUndef: badStat === undefined,
  })
  emit('case_1_proc_inspector', 2, 'live_member', {
    livePid,
  })
  console.log('CASE_PASS|case_1_proc_inspector')

  // Case 2: validateSubprocessSpec + childEnv
  const okSpec = { argv: ['echo', 'hi'], cwd: '/tmp', graceMs: 1000, stdio: { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' } }
  let validOk = true
  try { validateSubprocessSpec(okSpec as never) } catch { validOk = false }
  let badGrace = false
  try { validateSubprocessSpec({ ...okSpec, graceMs: 0 } as never) } catch { badGrace = true }
  let badArgv = false
  try { validateSubprocessSpec({ ...okSpec, argv: [''] } as never) } catch (e) {
    badArgv = (e as { code?: string }).code === 'SUBPROCESS_INVALID_ARGV'
  }
  const ac = new AbortController()
  ac.abort('stop-now')
  let preAborted = false
  try { validateSubprocessSpec({ ...okSpec, signal: ac.signal } as never) } catch (e) {
    preAborted = (e as Error).name === 'AbortError' && String(e).includes('stop-now')
  }
  const envMerged = childEnv({ MY_KEY: 'v1' })
  emit('case_2_spawn_validation', 1, 'validate', { validOk, badGrace, badArgv, preAborted })
  emit('case_2_spawn_validation', 2, 'child_env', { myKey: envMerged.MY_KEY })
  console.log('CASE_PASS|case_2_spawn_validation')

  // Case 3: runner-launch pure helpers (parseRunnerTargetArgv, consumeRunnerSelection, runnerStdio, resolveWindowsExecutable)
  const targetArgv = parseRunnerTargetArgv(['--', 'node', '-v'])
  let missingDelim = false
  try { parseRunnerTargetArgv(['node', '-v']) } catch { missingDelim = true }
  const rEnv: Record<string, string | undefined> = { DSH_SUBPROCESS_RUNNER: 'windows', KEEP: 'yes' }
  const consumed = consumeRunnerSelection(rEnv)
  const afterConsumed = rEnv.DSH_SUBPROCESS_RUNNER
  const directStdio = runnerStdio({ stdio: { stdin: 'ignore', stdout: 'inherit', stderr: 'pipe', control: 'pipe' } } as never, false)
  const ipcStdio = runnerStdio({ stdio: { stdin: 'pipe', stdout: 'inherit', stderr: 'pipe', control: 'pipe' } } as never, true)
  const resolved = resolveWindowsExecutable(
    'tool',
    'C:\\work',
    { PATH: 'C:\\bin;C:\\other' },
    (cand) => cand === 'C:\\bin\\tool.exe',
    { NODEFAULTCURRENTDIRECTORYINEXEPATH: '1' },
  )
  emit('case_3_runner_launch', 1, 'argv_and_env', { targetArgv, missingDelim, consumed, afterUndef: afterConsumed === undefined })
  emit('case_3_runner_launch', 2, 'stdio_and_exe', { directStdio, ipcStdio, resolved })
  console.log('CASE_PASS|case_3_runner_launch')
}

await main()
console.log('ALL_SPEC_PASS|3')
