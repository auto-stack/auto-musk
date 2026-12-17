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
import {
  withFileLock,
  writeFileAtomic,
  type FileLockOptions,
  type WriteFileAtomicOptions,
} from '@deepseek-ai/dsh-atomic-write'

const c1: string = DSH_HOME_DIR_NAME
const c2: string = DEFAULT_DSH_HOME_DISPLAY
const c3: string = DSH_HOME_ENV
const c4: string = AGENTS_HOME_DIR_NAME
const c5: string = DEFAULT_AGENTS_HOME_DISPLAY
const c6: string = AGENTS_HOME_ENV

const p1: Promise<string> = canonicalizeWatchPath('./foo')
const d1: string = defaultDshHome()
const d2: string = defaultAgentsHome()
const e1: string = expandHomePath('~/.dsh')
const r1: string = resolveDshHome(undefined, { DSH_HOME: '~/.dsh' })
const r2: string = resolveAgentsHome(undefined, { DSH_AGENTS_HOME: '~/.agents' })
const j1: string = dshHomePath('a', 'b')
const j2: string = dshCachePath('models')
const j3: string = dshCachePath({ dshHome: '~/.dsh' }, 'models')
const disp1: string = dshHomeDisplay(r1)
const disp2: string = agentsHomeDisplay(r2)

const wOpts: WriteFileAtomicOptions = { mode: 0o600, dirMode: 0o700 }
const w1: Promise<void> = writeFileAtomic('/tmp/x', 'hi', wOpts)
const w2: Promise<void> = writeFileAtomic('/tmp/y', new Uint8Array([1, 2]), { mode: 0o700 })

const lOpts: FileLockOptions = { waitMs: 500, signal: new AbortController().signal }
const l1: Promise<number> = withFileLock<number>('/tmp/x', async () => 42, lOpts)

// @ts-expect-error WriteFileAtomicOptions requires `mode`
const badWOpts: WriteFileAtomicOptions = { dirMode: 0o700 }
// @ts-expect-error dshCachePath requires `{ dshHome?: string } | string` as first arg
const badCache: string = dshCachePath(123)

void [c1, c2, c3, c4, c5, c6, p1, d1, d2, e1, r1, r2, j1, j2, j3, disp1, disp2, w1, w2, l1, badWOpts, badCache]
