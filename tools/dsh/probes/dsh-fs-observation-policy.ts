import { Context } from '@deepseek-ai/cordis'
import { FsTargetKey, FsVersion } from '@deepseek-ai/dsh-fs'
import type { FsObservation, FsTarget } from '@deepseek-ai/dsh-fs'
import * as FsPolicy from '@deepseek-ai/dsh-fs-observation-policy'

function emitTrace(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: caseId, step, op, ...fields }))
}

function target(path: string): FsTarget {
  return { targetKey: FsTargetKey(path), displayPath: path }
}

const present = (version: string): FsObservation => ({ kind: 'present', version: FsVersion(version) })
const absent: FsObservation = { kind: 'absent' }

async function writeIntent(ctx: Context, t: FsTarget, actor: any) {
  return await (ctx as any).waterfall('fs/write-intent', t, actor, () => undefined)
}

async function editIntent(ctx: Context, t: FsTarget, actor: any) {
  return await (ctx as any).waterfall('fs/edit-intent', t, actor, () => undefined)
}

async function deleteIntent(ctx: Context, t: FsTarget, actor: any) {
  return await (ctx as any).waterfall('fs/delete-intent', t, actor, () => undefined)
}

async function catchIntent(p: Promise<any>) {
  try {
    const val = await p
    return { ok: true, val }
  } catch (e: any) {
    return { ok: false, code: e?.code ?? '', message: e?.message ?? '' }
  }
}

async function case1RegistrationAndTeardown() {
  const c = 'case_1_registration_and_teardown'
  const ctx = new Context()
  const fiber = ctx.plugin(FsPolicy)
  await new Promise((r) => setTimeout(r, 0))
  const s = {}
  const exec = { agent: { session: s } }
  ;(ctx as any).emit('fs/observed', target('a.txt'), present('v1'), exec)
  const before = await writeIntent(ctx, target('a.txt'), exec)
  emitTrace(c, 1, 'mounted', {
    name: FsPolicy.name,
    hasService: (ctx as any).get('fsPolicy') !== undefined,
    beforeKind: before.kind,
    beforeVersion: before.version,
  })

  await fiber.dispose()
  const remount = ctx.plugin(FsPolicy)
  await new Promise((r) => setTimeout(r, 0))
  const after = await writeIntent(ctx, target('a.txt'), exec)
  emitTrace(c, 2, 'after_dispose_remount', {
    afterKind: after.kind,
  })
  await remount.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case2WriteIntentDecisions() {
  const c = 'case_2_write_intent_decisions'
  const ctx = new Context()
  FsPolicy.apply(ctx)
  const s = {}
  const exec = { agent: { session: s } }
  const wUnseen = await writeIntent(ctx, target('a.txt'), exec)
  const wNoActor = await writeIntent(ctx, target('a.txt'), undefined)
  const wNoAgent = await writeIntent(ctx, target('a.txt'), {})
  const wNoSess = await writeIntent(ctx, target('a.txt'), { agent: {} })
  emitTrace(c, 1, 'unseen_and_ownerless', {
    unseen: wUnseen.kind,
    noActor: wNoActor.kind,
    noAgent: wNoAgent.kind,
    noSess: wNoSess.kind,
  })

  ;(ctx as any).emit('fs/observed', target('a.txt'), present('v7'), exec)
  const wPresent = await writeIntent(ctx, target('a.txt'), exec)
  ;(ctx as any).emit('fs/observed', target('b.txt'), absent, exec)
  const wAbsent = await writeIntent(ctx, target('b.txt'), exec)
  emitTrace(c, 2, 'present_and_absent', {
    presentKind: wPresent.kind,
    presentVersion: wPresent.version,
    absentKind: wAbsent.kind,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3EditAndDeleteIntentGuards() {
  const c = 'case_3_edit_and_delete_intent_guards'
  const ctx = new Context()
  FsPolicy.apply(ctx)
  const exec = { agent: { session: {} } }
  const eUnseen = await catchIntent(editIntent(ctx, target('a.txt'), exec))
  const eNoOwner = await catchIntent(editIntent(ctx, target('a.txt'), undefined))
  const dUnseen = await catchIntent(deleteIntent(ctx, target('a.txt'), exec))
  emitTrace(c, 1, 'unobserved_errors', {
    editCode: eUnseen.code,
    editMsg: eUnseen.message,
    noOwnerCode: eNoOwner.code,
    delCode: dUnseen.code,
    delMsg: dUnseen.message,
  })

  ;(ctx as any).emit('fs/observed', target('a.txt'), present('v3'), exec)
  ;(ctx as any).emit('fs/observed', target('gone.txt'), absent, exec)
  const eOk = await catchIntent(editIntent(ctx, target('a.txt'), exec))
  const dOk = await catchIntent(deleteIntent(ctx, target('a.txt'), exec))
  const eAbs = await catchIntent(editIntent(ctx, target('gone.txt'), exec))
  const dAbs = await catchIntent(deleteIntent(ctx, target('gone.txt'), exec))
  emitTrace(c, 2, 'present_and_absent_guards', {
    editOk: eOk.ok,
    editVersion: eOk.val?.version ?? '',
    delOk: dOk.ok,
    delVersion: dOk.val?.version ?? '',
    editAbsCode: eAbs.code,
    editAbsMsg: eAbs.message,
    delAbsCode: dAbs.code,
    delAbsMsg: dAbs.message,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4OwnerIsolationAndUpdates() {
  const c = 'case_4_owner_isolation_and_updates'
  const ctx = new Context()
  FsPolicy.apply(ctx)
  const execA = { agent: { session: {} } }
  const execB = { agent: { session: {} } }
  ;(ctx as any).emit('fs/observed', target('shared.txt'), present('v1'), execA)
  const wA1 = await writeIntent(ctx, target('shared.txt'), execA)
  const wB1 = await writeIntent(ctx, target('shared.txt'), execB)
  const eB1 = await catchIntent(editIntent(ctx, target('shared.txt'), execB))
  emitTrace(c, 1, 'isolated_owners', {
    aKind: wA1.kind,
    aVer: wA1.version,
    bKind: wB1.kind,
    bEditCode: eB1.code,
  })

  ;(ctx as any).emit('fs/observed', target('shared.txt'), present('v2'), execA)
  const wA2 = await writeIntent(ctx, target('shared.txt'), execA)
  ;(ctx as any).emit('fs/observed', target('shared.txt'), absent, execA)
  const wA3 = await writeIntent(ctx, target('shared.txt'), execA)
  const dA3 = await catchIntent(deleteIntent(ctx, target('shared.txt'), execA))
  emitTrace(c, 2, 'version_advance_and_delete', {
    a2Kind: wA2.kind,
    a2Ver: wA2.version,
    a3Kind: wA3.kind,
    a3DelCode: dA3.code,
  })
  console.log(`CASE_PASS|${c}`)
}

async function main() {
  await case1RegistrationAndTeardown()
  await case2WriteIntentDecisions()
  await case3EditAndDeleteIntentGuards()
  await case4OwnerIsolationAndUpdates()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
