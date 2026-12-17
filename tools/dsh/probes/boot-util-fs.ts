import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  AGENTS_HOME_DIR_NAME,
  AGENTS_HOME_ENV,
  DEFAULT_AGENTS_HOME_DISPLAY,
  DEFAULT_DSH_HOME_DISPLAY,
  DSH_HOME_DIR_NAME,
  DSH_HOME_ENV,
  agentsHomeDisplay,
  canonicalizeWatchPath,
  defaultAgentsHome,
  defaultDshHome,
  dshCachePath,
  dshHomeDisplay,
  dshHomePath,
  expandHomePath,
  resolveAgentsHome,
  resolveDshHome,
} from '@deepseek-ai/dsh-home-paths'
import { withFileLock, writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function normSlashes(p: string): string {
  return p.replaceAll('\\', '/')
}

function normHomeOrCwd(p: string, base: string, token: string): string {
  const np = normSlashes(p)
  const nb = normSlashes(base)
  if (process.platform === 'win32') {
    if (np.toLowerCase() === nb.toLowerCase()) return token
    if (np.toLowerCase().startsWith(`${nb.toLowerCase()}/`)) return `${token}${np.slice(nb.length)}`
  } else {
    if (np === nb) return token
    if (np.startsWith(`${nb}/`)) return `${token}${np.slice(nb.length)}`
  }
  return np
}

function normHome(p: string): string {
  return normHomeOrCwd(p, homedir(), '<HOME>')
}

function normRoot(p: string): string {
  let s = normHomeOrCwd(p, process.cwd(), '<CWD>')
  s = normHomeOrCwd(s, homedir(), '<HOME>')
  if (/^[A-Za-z]:\//.test(s)) return s.slice(2)
  return s
}

async function runCase1(): Promise<void> {
  const c = 'case_1_v01_home_paths_expand_resolve_display'

  trace(c, 1, 'constants_and_expand_home_path', {
    dsh_dir: DSH_HOME_DIR_NAME,
    dsh_display: DEFAULT_DSH_HOME_DISPLAY,
    dsh_env: DSH_HOME_ENV,
    agents_dir: AGENTS_HOME_DIR_NAME,
    agents_display: DEFAULT_AGENTS_HOME_DISPLAY,
    agents_env: AGENTS_HOME_ENV,
    exp_tilde_is_home: expandHomePath('~') === homedir(),
    exp_fwd: normHome(expandHomePath('~/.dsh')),
    exp_back: normHome(expandHomePath('~\\.dsh')),
    exp_abs: expandHomePath('/tmp/.dsh'),
    exp_other: expandHomePath('~other/.dsh'),
  })

  const dshDefault = resolveDshHome(undefined, {})
  const agentsDefault = resolveAgentsHome(undefined, {})
  trace(c, 2, 'resolve_home_and_display', {
    dsh_explicit_abs: normRoot(resolveDshHome('/tmp/explicit-dsh', { DSH_HOME: '~/env-dsh' })),
    dsh_explicit_rel: normRoot(resolveDshHome('./rel-dsh', {})),
    dsh_env_only: normRoot(resolveDshHome(undefined, { DSH_HOME: '~/env-dsh' })),
    dsh_blank_is_default: dshDefault === defaultDshHome() && resolveDshHome(undefined, { DSH_HOME: '   ' }) === defaultDshHome(),
    agents_explicit_abs: normRoot(resolveAgentsHome('/tmp/explicit-agents', { DSH_AGENTS_HOME: '~/env-agents' })),
    agents_env_only: normRoot(resolveAgentsHome(undefined, { DSH_AGENTS_HOME: '~/env-agents' })),
    agents_empty_is_default: agentsDefault === defaultAgentsHome() && resolveAgentsHome(undefined, { DSH_AGENTS_HOME: '' }) === defaultAgentsHome(),
    disp_dsh_default: dshHomeDisplay(resolve(defaultDshHome())),
    disp_dsh_custom: dshHomeDisplay('/some/other/root'),
    disp_agents_default: agentsHomeDisplay(resolve(defaultAgentsHome())),
    disp_agents_custom: agentsHomeDisplay('/some/other/root'),
  })

  casePass(c)
}

async function runCase2(): Promise<void> {
  const c = 'case_2_v02_home_paths_cache_and_canonicalize'
  const prevEnv = process.env.DSH_HOME
  process.env.DSH_HOME = '~/env-dsh'
  try {
    trace(c, 1, 'dsh_home_and_cache_paths', {
      home_root: normRoot(dshHomePath()),
      home_sub: normRoot(dshHomePath('storages', 'cache')),
      cache_root: normRoot(dshCachePath()),
      cache_seg: normRoot(dshCachePath('models', 'index.json')),
      cache_opt_explicit: normRoot(dshCachePath({ dshHome: '~/explicit-dsh' }, 'attachments', 'request-images')),
      cache_opt_empty: normRoot(dshCachePath({}, 'attachments')),
    })
  } finally {
    if (prevEnv === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevEnv
  }

  const root = await mkdtemp(join(tmpdir(), 'dsh035-watch-'))
  try {
    const target = join(root, 'target')
    const alias = join(root, 'alias')
    await mkdir(target)
    await symlink(target, alias, process.platform === 'win32' ? 'junction' : 'dir')
    const realRoot = normSlashes(await realpath(root))
    const canonAlias = normSlashes(await canonicalizeWatchPath(alias))
    const canonMissing = normSlashes(await canonicalizeWatchPath(join(alias, 'later', 'config.yml')))
    const realTarget = normSlashes(await realpath(target))

    const filePath = join(root, 'file')
    await writeFile(filePath, 'not a directory')
    let enotdirCode = ''
    try {
      await canonicalizeWatchPath(join(filePath, 'child'))
    } catch (err) {
      enotdirCode = String((err as NodeJS.ErrnoException).code ?? '')
    }

    trace(c, 2, 'canonicalize_watch_path', {
      alias_matches_target: canonAlias === realTarget,
      missing_suffix: canonMissing.startsWith(`${realRoot}/`) ? `<TMP>${canonMissing.slice(realRoot.length)}` : canonMissing,
      file_ancestor_code: enotdirCode,
    })
  } finally {
    await rm(root, { recursive: true, force: true })
  }

  casePass(c)
}

async function runCase3(): Promise<void> {
  const c = 'case_3_v03_atomic_write_binary_nested_and_lock_lifecycle'
  const dir = await mkdtemp(join(tmpdir(), 'dsh035-aw-'))
  try {
    const binPath = join(dir, 'native-helper')
    const bytes = new Uint8Array([0, 255, 128, 0xcf, 0xfa, 0xed, 0xfe])
    await writeFileAtomic(binPath, bytes, { mode: 0o700 })
    const readBack = Array.from(await readFile(binPath))

    const docPath = join(dir, 'nested', 'deep', 'doc.yaml')
    await writeFileAtomic(docPath, 'a: 1\n', { dirMode: 0o700, mode: 0o600 })
    const firstText = await readFile(docPath, 'utf8')
    await writeFileAtomic(docPath, 'b: 2\n', { mode: 0o600 })
    const secondText = await readFile(docPath, 'utf8')
    const tmpLeft = (await readdir(join(dir, 'nested', 'deep'))).filter(e => e.includes('.tmp')).length

    trace(c, 1, 'write_file_atomic_binary_and_nested', {
      binary_bytes: readBack,
      first_text: firstText,
      second_text: secondText,
      tmp_leftover: tmpLeft,
    })

    const lockTarget = join(dir, 'locked.txt')
    const res = await withFileLock(lockTarget, async () => 'ok-result')
    let lockRemovedAfterOk = false
    try {
      await stat(`${lockTarget}.lock`)
    } catch (err) {
      lockRemovedAfterOk = (err as NodeJS.ErrnoException).code === 'ENOENT'
    }

    let threwMsg = ''
    try {
      await withFileLock(lockTarget, async () => { throw new Error('boom-op') })
    } catch (err) {
      threwMsg = (err as Error).message
    }
    let lockRemovedAfterErr = false
    try {
      await stat(`${lockTarget}.lock`)
    } catch (err) {
      lockRemovedAfterErr = (err as NodeJS.ErrnoException).code === 'ENOENT'
    }

    const blocker = join(dir, 'blocker-file')
    await writeFile(blocker, 'regular')
    let opCalled = false
    let invalidRejected = false
    try {
      await withFileLock(join(blocker, 'doc'), async () => { opCalled = true })
    } catch {
      invalidRejected = true
    }

    trace(c, 2, 'with_file_lock_lifecycle_and_invalid_parent', {
      lock_ok_result: res,
      lock_removed_ok: lockRemovedAfterOk,
      lock_err_msg: threwMsg,
      lock_removed_err: lockRemovedAfterErr,
      invalid_parent_rejected: invalidRejected,
      invalid_parent_op_called: opCalled,
    })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }

  casePass(c)
}

async function runCase4(): Promise<void> {
  const c = 'case_4_v04_atomic_lock_contention_takeover_and_claim_sha256'
  const dir = await mkdtemp(join(tmpdir(), 'dsh035-lk-'))
  const origKill = process.kill.bind(process)
  try {
    const tAbort = join(dir, 'abort.txt')
    const preCtrl = new AbortController()
    preCtrl.abort()
    let preOpCalled = false
    let preAborted = false
    try {
      await withFileLock(tAbort, async () => { preOpCalled = true }, { signal: preCtrl.signal })
    } catch {
      preAborted = true
    }

    let releaseHolder = (): void => {}
    const held = new Promise<void>(r => { releaseHolder = r })
    let enteredHolder = (): void => {}
    const entered = new Promise<void>(r => { enteredHolder = r })
    const holder = withFileLock(tAbort, async () => {
      enteredHolder()
      await held
    })
    await entered
    const waitCtrl = new AbortController()
    let waitAborted = false
    try {
      const waiter = withFileLock(tAbort, async () => {}, { waitMs: 10_000, signal: waitCtrl.signal })
      waitCtrl.abort()
      await waiter
    } catch {
      waitAborted = true
    } finally {
      releaseHolder()
      await holder
    }

    const badRecords = ['', '123', 'abc\n', '0\n', '2147483648\n', `${process.pid}\n`, '__DIR__']
    let badTimedOut = 0
    for (let i = 0; i < badRecords.length; i++) {
      const badTarget = join(dir, `bad-${i}`)
      const lockPath = `${badTarget}.lock`
      if (badRecords[i] === '__DIR__') await mkdir(lockPath)
      else await writeFile(lockPath, badRecords[i]!)
      try {
        await withFileLock(badTarget, async () => {}, { waitMs: 30 })
      } catch (err) {
        if ((err as Error).message.startsWith('atomic-write: timed out waiting for the writer lock at ')) {
          badTimedOut += 1
        }
      }
    }

    trace(c, 1, 'abort_and_un_takeoverable_records', {
      pre_aborted: preAborted,
      pre_op_called: preOpCalled,
      wait_aborted: waitAborted,
      bad_records_checked: badRecords.length,
      bad_records_timed_out: badTimedOut,
    })

    const deadPid = 2_000_000_000
    const deadRecord = `${deadPid}\n`
    ;(process as { kill: typeof process.kill }).kill = ((target: number, signal?: string | number) => {
      if (target === deadPid) {
        throw Object.assign(new Error('ESRCH: injected'), { code: 'ESRCH' })
      }
      return origKill(target, signal)
    }) as typeof process.kill

    const deadTarget = join(dir, 'dead-doc')
    await writeFile(`${deadTarget}.lock`, deadRecord)
    const deadResult = await withFileLock(deadTarget, async () => 'acquired-dead', { waitMs: 100 })
    let deadLockGone = false
    try {
      await stat(`${deadTarget}.lock`)
    } catch (err) {
      deadLockGone = (err as NodeJS.ErrnoException).code === 'ENOENT'
    }

    const claimHash16 = createHash('sha256').update(deadRecord).digest('hex').slice(0, 16)
    const claimedTarget = join(dir, 'claimed-doc')
    await writeFile(`${claimedTarget}.lock`, deadRecord)
    await writeFile(`${claimedTarget}.lock.takeover-${claimHash16}`, '1\n')
    let claimedTimedOut = false
    try {
      await withFileLock(claimedTarget, async () => 'never', { waitMs: 40 })
    } catch (err) {
      claimedTimedOut = (err as Error).message.startsWith('atomic-write: timed out waiting for the writer lock at ')
    }
    const claimedPreserved = (await readFile(`${claimedTarget}.lock`, 'utf8')) === deadRecord

    trace(c, 2, 'dead_pid_takeover_and_sha256_claim_block', {
      dead_takeover_result: deadResult,
      dead_lock_gone: deadLockGone,
      claim_hash_16: claimHash16,
      claimed_timed_out: claimedTimedOut,
      claimed_lock_preserved: claimedPreserved,
    })
  } finally {
    ;(process as { kill: typeof process.kill }).kill = origKill
    await rm(dir, { recursive: true, force: true })
  }

  casePass(c)
}

async function main(): Promise<void> {
  await runCase1()
  await runCase2()
  await runCase3()
  await runCase4()
  rawStdoutLog('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
