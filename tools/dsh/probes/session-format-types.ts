import {
  createSessionFormatCatalog,
  createSessionFormatChain,
  defineSessionFormatMigration,
  inspectSessionFormatVersion,
  isSessionFormatJsonObject,
  parseSessionFormatLogFilename,
  SessionFormatError,
  SessionFormatEventCollector,
  sessionFormatCount,
  sessionFormatLogFilename,
  sessionFormatSafeInteger,
  SessionFormatUnsupportedMigrationError,
  sessionFormatVersion,
  snapshotSessionFormatHeader,
  snapshotSessionFormatJson,
  type SessionFormatArtifact,
  type SessionFormatCatalog,
  type SessionFormatChain,
  type SessionFormatHeader,
  type SessionFormatHeaderReadResult,
  type SessionFormatMigration,
} from '@deepseek-ai/dsh-session-format'

const err: SessionFormatError = new SessionFormatUnsupportedMigrationError('missing step')
const hdr: SessionFormatHeader = { version: 4, id: 's1', createdAt: 1, isSeeded: false, delegationDepth: 0 }
const snapH: SessionFormatHeader = snapshotSessionFormatHeader(hdr)
const snapJ = snapshotSessionFormatJson({ a: 1 })
const okObj: boolean = isSessionFormatJsonObject(snapJ)
const cnt: number = sessionFormatCount(1, 'c')
const sint: number = sessionFormatSafeInteger(-1, 'i')
const ver: number = sessionFormatVersion(4)
const iver: number = inspectSessionFormatVersion(hdr)
const fname: string = sessionFormatLogFilename(4)
const parsed: number | undefined = parseSessionFormatLogFilename(fname)
const collector: SessionFormatEventCollector = new SessionFormatEventCollector()

const mig: SessionFormatMigration = defineSessionFormatMigration({
  name: 'm01',
  fromVersion: 0,
  toVersion: 1,
  migrateHeader: h => ({ ...h, version: 1 }),
  validateTargetHeader: () => {},
  createStage: () => ({
    transformEvent: (ev, out) => { out.emitEvent(ev) },
    transformRun: (run, out) => { out.emitRun(run) },
    finish: () => 0,
  }),
})

const chain: SessionFormatChain = createSessionFormatChain({
  currentVersion: 1,
  migrations: [mig],
  restoreCurrentHeader: h => h,
})

function checkCatalog(cat: SessionFormatCatalog): SessionFormatArtifact {
  const res: SessionFormatHeaderReadResult = cat.readHeader(hdr)
  void res
  const restore = cat.createRestore(hdr, { recovery: 'strict', validation: 'current' })
  return restore.finish()
}

// Negative type checks
// @ts-expect-error delegationDepth requires number, not string
const _badHeader: SessionFormatHeader = { version: 4, id: 's', createdAt: 1, isSeeded: false, delegationDepth: '0' }
// @ts-expect-error sessionFormatLogFilename expects number, not string
const _badFname: string = sessionFormatLogFilename('4')
// @ts-expect-error validation must be 'current' | 'transformed'
const _badRestore = (cat: SessionFormatCatalog) => cat.createRestore(hdr, { recovery: 'strict', validation: 'lax' })

void [err, snapH, okObj, cnt, sint, ver, iver, parsed, collector, chain, checkCatalog, createSessionFormatCatalog, _badHeader, _badFname, _badRestore]
