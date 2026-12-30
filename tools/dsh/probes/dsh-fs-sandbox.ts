import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, parse } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { FileSystem, FsError } from '@deepseek-ai/dsh-fs'
import { LocalFileSystem } from '@deepseek-ai/dsh-fs-local'
import { parsePatch } from '@deepseek-ai/dsh-fs-patch'
import SandboxPolicyService from '@deepseek-ai/dsh-sandbox-policy'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import { SandboxedFileSystem } from '@deepseek-ai/dsh-fs-sandbox'
import { isPathUnder } from './rc/packages/fs/fs-sandbox/src/containment.ts'
import { outsideTempWorkspaceParent } from './rc/scripts/snapshot-workspace-parent.ts'

function emitTrace(caseId: string, step: number, fields: Record<string, unknown>): void {
  process.stdout.write(`TRACE|${JSON.stringify({ case: caseId, op: caseId, step, ...fields })}\n`)
}

async function asyncErrInfo(fn: () => Promise<unknown>): Promise<{ code: string; isFsError: boolean }> {
  try {
    await fn()
    return { code: 'NO_ERROR', isFsError: false }
  } catch (err) {
    const e = err as { code?: unknown }
    return {
      code: typeof e?.code === 'string' ? e.code : 'UNKNOWN',
      isFsError: err instanceof FsError,
    }
  }
}

async function boot(mode: 'read-only' | 'workspace-write' | 'danger-full-access', workspace: string) {
  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SandboxPolicyService, { mode, workspaceRoot: workspace })
  const fiber = await ctx.plugin(SandboxedFileSystem, { cwd: workspace })
  return { ctx, fs: ctx.fs as SandboxedFileSystem, fiber }
}

async function case1ContainmentRules(): Promise<void> {
  const cid = 'case_1_containment_rules'
  const base = mkdtempSync(join(tmpdir(), 'dsh-sbfs-c1-'))
  try {
    const allowed = join(base, 'allowed')
    const outside = join(base, 'outside')
    const blocker = join(base, 'blocker')
    mkdirSync(allowed)
    mkdirSync(outside)
    writeFileSync(blocker, 'not a directory')

    const equalOk = await isPathUnder(base, base)
    const childOk = await isPathUnder(join(base, 'child'), base)
    const rootOk = await isPathUnder(base, parse(base).root)
    const ciOk = await isPathUnder(join(base.toUpperCase(), 'child'), base.toLowerCase(), false)
    const csOk = await isPathUnder(join(base, 'case-sensitive-child'), base, true)
    emitTrace(cid, 1, { equalOk, childOk, rootOk, ciOk, csOk })

    const outsideOk = await isPathUnder(join(outside, 'file.txt'), allowed)
    const missingRootOk = await isPathUnder(join(outside, 'file.txt'), join(base, 'missing-root'))
    let fileBlockerOutcome = 'false'
    try {
      fileBlockerOutcome = (await isPathUnder(join(blocker, 'child.txt'), allowed)) ? 'true' : 'false'
    } catch (err) {
      const e = err as { code?: unknown }
      fileBlockerOutcome = `ERR:${typeof e?.code === 'string' ? e.code : 'UNKNOWN'}`
    }
    const missingCase = join(base, 'missing-case')
    const csMismatchOk = await isPathUnder(join(missingCase.toUpperCase(), 'child'), missingCase.toLowerCase(), true)
    const siblingPrefixOk = await isPathUnder(join(base, 'allowed-sibling', 'x.txt'), allowed)
    emitTrace(cid, 2, { outsideOk, missingRootOk, fileBlockerOutcome, csMismatchOk, siblingPrefixOk })
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
  process.stdout.write(`CASE_PASS|${cid}\n`)
}

async function case2SandboxModesAndReads(): Promise<void> {
  const cid = 'case_2_sandbox_modes_and_reads'
  const base = mkdtempSync(join(tmpdir(), 'dsh-sbfs-c2-'))
  try {
    const ws = join(base, 'ws')
    const out = join(base, 'out')
    mkdirSync(ws)
    mkdirSync(out)
    const b = await boot('read-only', ws)
    try {
      const readPath = join(ws, 'readable.txt')
      writeFileSync(readPath, 'hello')
      const readVal = await b.fs.readText(await b.fs.resolve(readPath))
      emitTrace(cid, 1, {
        inheritsSandboxed: b.fs instanceof SandboxedFileSystem,
        inheritsLocal: b.fs instanceof LocalFileSystem,
        inheritsFs: b.fs instanceof FileSystem,
        sandboxMode: b.fs.sandboxMode,
        readVal,
      })

      const denyPath = join(ws, 'denied.txt')
      const wErr = await asyncErrInfo(async () => b.fs.writeText(await b.fs.resolve(denyPath), 'x'))
      const eErr = await asyncErrInfo(async () => b.fs.editText(await b.fs.resolve(readPath), { oldString: 'hello', newString: 'bye', replaceAll: false }))
      const ops = parsePatch('*** Begin Patch\n*** Update File: readable.txt\n@@\n-hello\n+patched\n*** End Patch')
      const upd = ops[0]
      if (upd?.kind !== 'update') throw new Error('expected update')
      const pErr = await asyncErrInfo(async () => b.fs.patchText(await b.fs.resolve(readPath), upd.hunks))
      const dErr = await asyncErrInfo(async () => b.fs.deleteFile(await b.fs.resolve(readPath)))
      const mErr = await asyncErrInfo(async () => b.fs.moveFile(await b.fs.resolve(readPath), await b.fs.resolve(join(out, 'm.txt')), {}))
      emitTrace(cid, 2, {
        writeCode: wErr.code,
        writeIsFsError: wErr.isFsError,
        writeExists: existsSync(denyPath),
        editCode: eErr.code,
        editUnchanged: readFileSync(readPath, 'utf8') === 'hello',
        patchCode: pErr.code,
        deleteCode: dErr.code,
        moveCode: mErr.code,
      })
    } finally {
      await b.fiber.dispose()
    }
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
  process.stdout.write(`CASE_PASS|${cid}\n`)
}

async function case3WorkspaceWriteAndEscalation(): Promise<void> {
  const cid = 'case_3_workspace_write_and_escalation'
  const base = mkdtempSync(join(outsideTempWorkspaceParent(), '.dsh-sbfs-c3-'))
  const tmpArea = mkdtempSync(join(tmpdir(), 'dsh-sbfs-tmp-'))
  try {
    const ws = join(base, 'ws')
    const out = join(base, 'out')
    mkdirSync(ws)
    mkdirSync(out)
    const b = await boot('workspace-write', ws)
    try {
      const okPath = join(ws, 'nested', 'ok.txt')
      const wOk = await b.fs.writeText(await b.fs.resolve(okPath), 'inside')
      const tmpPath = join(tmpArea, 'temp.txt')
      await b.fs.writeText(await b.fs.resolve(tmpPath), 'temp')
      const outPath = join(out, 'escape.txt')
      const outErr = await asyncErrInfo(async () => b.fs.writeText(await b.fs.resolve(outPath), 'x'))
      const travPath = join(ws, '..', 'sibling-escape.txt')
      const travErr = await asyncErrInfo(async () => b.fs.writeText(await b.fs.resolve(travPath), 'x'))
      const invalidPolicy = { mode: 'workspace-write' as const, workspaceRoot: ws, additionalWritableRoots: [join(base, 'missing')] }
      const invErr = await asyncErrInfo(async () => b.fs.writeText(await b.fs.resolve(join(ws, 'blocked.txt')), 'x', undefined, undefined, invalidPolicy))
      const srcT = await b.fs.resolve(okPath)
      const outT = await b.fs.resolve(outPath)
      const moveOutErr = await asyncErrInfo(async () => b.fs.moveFile(srcT, outT, {}))
      emitTrace(cid, 1, {
        insideOp: wOk.operation,
        tmpContent: readFileSync(tmpPath, 'utf8'),
        outsideCode: outErr.code,
        outsideExists: existsSync(outPath),
        traversalCode: travErr.code,
        invalidRootCode: invErr.code,
        moveOutCode: moveOutErr.code,
      })
    } finally {
      await b.fiber.dispose()
    }

    const r = await boot('read-only', ws)
    try {
      const escWs = join(ws, 'escalated.txt')
      await r.fs.writeText(await r.fs.resolve(escWs), 'granted', undefined, undefined, { mode: 'workspace-write', workspaceRoot: ws })
      const plainErr = await asyncErrInfo(async () => r.fs.writeText(await r.fs.resolve(join(ws, 'plain.txt')), 'x'))
      const escFull = join(out, 'granted-full.txt')
      await r.fs.writeText(await r.fs.resolve(escFull), 'full', undefined, undefined, { mode: 'danger-full-access', workspaceRoot: ws })
      emitTrace(cid, 2, {
        escalatedWsContent: readFileSync(escWs, 'utf8'),
        neighborStillDeniedCode: plainErr.code,
        escalatedFullContent: readFileSync(escFull, 'utf8'),
      })
    } finally {
      await r.fiber.dispose()
    }
  } finally {
    rmSync(base, { recursive: true, force: true })
    rmSync(tmpArea, { recursive: true, force: true })
  }
  process.stdout.write(`CASE_PASS|${cid}\n`)
}

async function main(): Promise<void> {
  await case1ContainmentRules()
  await case2SandboxModesAndReads()
  await case3WorkspaceWriteAndEscalation()
  process.stdout.write('ALL_SPEC_PASS|3\n')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
