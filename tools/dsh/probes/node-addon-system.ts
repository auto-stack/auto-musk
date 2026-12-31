// Behavioral trace probe for PLAN-198 (`@deepseek-ai/node-addon-system`).
import { isAbsolute, join } from 'node:path'
import {
  LAUNCHER_BIN,
  LAUNCHER_FAILURE_EXIT,
  grantArgs,
  launcherPath,
  probe,
} from './rc/native/system/packages/entry/src/index.ts'
import { tryLockExclusive } from './rc/native/system/packages/entry/src/flock.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function main(): Promise<void> {
  // Case 1: constants & grantArgs
  emit('case_1_constants_and_grants', 1, 'constants', {
    launcherBin: LAUNCHER_BIN,
    failureExit: LAUNCHER_FAILURE_EXIT,
  })
  emit('case_1_constants_and_grants', 2, 'grant_args', {
    empty: grantArgs({}),
    roOnly: grantArgs({ readOnly: ['/'] }),
    both: grantArgs({ readOnly: ['/', '/opt'], readWrite: ['/tmp/work'] }),
    rwFirstInput: grantArgs({ readWrite: ['/a'], readOnly: ['/b'] }),
  })
  console.log('CASE_PASS|case_1_constants_and_grants')

  // Case 2: launcherPath & probe (missing binary verdict)
  const platPkg = `@deepseek-ai/node-addon-system-${process.platform}-${process.arch}`
  let seenSpec = ''
  const resolved = launcherPath((spec: string) => {
    seenSpec = spec
    return join('/fake-install', spec)
  })
  const fallback = launcherPath(() => {
    throw new Error('not installed')
  })
  const suffix = join('node_modules', ...platPkg.split('/'), 'bin', LAUNCHER_BIN)
  emit('case_2_launcher_and_probe', 1, 'launcher_path', {
    specMatched: seenSpec === `${platPkg}/package.json`,
    resolvedEndsWithBin: resolved.endsWith(join(platPkg, 'bin', LAUNCHER_BIN)),
    fallbackAbsolute: isAbsolute(fallback),
    fallbackMatchesLayout: fallback.includes(suffix),
  })
  const missingVerdict = probe('/nonexistent/nalr-no-such-launcher', { timeoutMs: 500 })
  emit('case_2_launcher_and_probe', 2, 'probe_verdict', {
    missingVerdict,
  })
  console.log('CASE_PASS|case_2_launcher_and_probe')

  // Case 3: tryLockExclusive unsupported platform rejection on Windows
  let code = ''
  let syscall = ''
  let rejected = false
  try {
    await tryLockExclusive(3)
  } catch (e) {
    rejected = true
    const err = e as { code?: string; syscall?: string }
    code = err.code ?? ''
    syscall = err.syscall ?? ''
  }
  emit('case_3_flock_contract', 1, 'unsupported_platform', {
    rejected,
    code,
    syscall,
  })
  emit('case_3_flock_contract', 2, 'contract_meta', {
    isFn: typeof tryLockExclusive === 'function',
  })
  console.log('CASE_PASS|case_3_flock_contract')
}

await main()
console.log('ALL_SPEC_PASS|3')
