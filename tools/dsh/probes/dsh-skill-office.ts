import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import * as skillOffice from '@deepseek-ai/dsh-skill-office'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ ...fields, case: caseId, step, op }))
}

function makeCtx() {
  const ctx = new Context()
  const warnings: string[] = []
  let provider: any = undefined
  let invalidations = 0
  const control = { invalidate: () => { invalidations += 1 } }
  ctx.provide('skills', {
    registerProvider: (factory: any) => {
      provider = factory(control)
      return () => {}
    },
  } as any)
  ;(ctx as any).logger = {
    warn: (msg: string) => { warnings.push(msg) },
  }
  return { ctx, warnings, getProvider: () => provider, getInvalidations: () => invalidations }
}

async function main() {
  const root = await mkdtemp(join(tmpdir(), 'dsh-skill-office-probe-'))
  try {
    const names = ['office', 'office-docx', 'office-pptx', 'office-xlsx']
    for (const nm of names) {
      await mkdir(join(root, nm))
      await writeFile(
        join(root, nm, 'SKILL.md'),
        `---\nname: ${nm}\ndescription: "desc for ${nm}"\n---\n\nBody of ${nm}.\n`,
        'utf8',
      )
    }

    // Case 1: metadata, relative assetRoot error, complete discovery
    const c1 = 'case_1_metadata_and_discovery'
    let relErrMsg = ''
    try {
      skillOffice.apply(makeCtx().ctx, { assetRoot: 'relative/path', pythonEnvironment: 'workspace-dependencies' })
    } catch (e: unknown) {
      relErrMsg = e instanceof Error ? e.message : String(e)
    }
    emit(c1, 1, 'metadata_and_guard', {
      name: skillOffice.name,
      inject: skillOffice.inject,
      relErrMsg,
    })

    const h1 = makeCtx()
    skillOffice.apply(h1.ctx, { assetRoot: root, pythonEnvironment: 'workspace-dependencies' })
    const p1 = h1.getProvider()
    const cat1 = await p1.list({})
    emit(c1, 2, 'discovery_complete', {
      providerName: p1.name,
      complete: cat1.complete,
      names: cat1.candidates.map((x: any) => x.name),
      descs: cat1.candidates.map((x: any) => x.description),
      ranks: cat1.candidates.map((x: any) => x.rank),
      sources: cat1.candidates.map((x: any) => x.source),
      noBackslash: cat1.candidates.every((x: any) => !x.resourceBase.path.includes('\\')),
    })
    console.log('CASE_PASS|' + c1)

    // Case 2: get() and pythonEnvironment section injection
    const c2 = 'case_2_get_and_python_env'
    const cOffice = cat1.candidates.find((x: any) => x.name === 'office')
    const cDocx = cat1.candidates.find((x: any) => x.name === 'office-docx')
    const gOffice = await p1.get(cOffice, {})
    const gDocxWs = await p1.get(cDocx, {})
    emit(c2, 1, 'get_workspace_deps', {
      officeHasPy: gOffice.content.includes('## Python environment'),
      officeStrippedRank: !('rank' in gOffice) && !('locator' in gOffice),
      docxHasPy: gDocxWs.content.includes('## Python environment'),
      docxMentionsTool: gDocxWs.content.includes('load_workspace_dependencies'),
    })

    const h2 = makeCtx()
    skillOffice.apply(h2.ctx, { assetRoot: root, pythonEnvironment: 'user' })
    const p2 = h2.getProvider()
    const cat2 = await p2.list({})
    const gDocxUser = await p2.get(cat2.candidates.find((x: any) => x.name === 'office-docx'), {})
    emit(c2, 2, 'get_user_python', {
      docxHasPy: gDocxUser.content.includes('## Python environment'),
      docxMentionsPath: gDocxUser.content.includes('`python3` or `python` on PATH'),
      docxNoBundledTool: !gDocxUser.content.includes('load_workspace_dependencies'),
    })
    console.log('CASE_PASS|' + c2)

    // Case 3: persistent failure, warning dedup, invalidation, and recovery
    const c3 = 'case_3_failures_and_invalidation'
    const missingRoot = await mkdtemp(join(tmpdir(), 'dsh-skill-office-miss-'))
    try {
      await mkdir(join(missingRoot, 'office'))
      await writeFile(join(missingRoot, 'office', 'SKILL.md'), '---\ndescription: ok\n---\n\nLine 1.\r\nLine 2.\n', 'utf8')
      await mkdir(join(missingRoot, 'office-docx'))
      await writeFile(join(missingRoot, 'office-docx', 'SKILL.md'), '---\ndescription: bad\n---\n\nBefore break.\n', 'utf8')
      await mkdir(join(missingRoot, 'office-pptx'))
      await writeFile(join(missingRoot, 'office-pptx', 'SKILL.md'), '---\ndescription: 3\n---\n\nNum desc.\n', 'utf8')
      await mkdir(join(missingRoot, 'office-xlsx'))
      await writeFile(join(missingRoot, 'office-xlsx', 'SKILL.md'), '---\nnull\n---\n\nNull fm.\n', 'utf8')
      const h3 = makeCtx()
      skillOffice.apply(h3.ctx, { assetRoot: missingRoot, pythonEnvironment: 'workspace-dependencies' })
      const p3 = h3.getProvider()
      const firstList = await p3.list({})
      const secondList = await p3.list({})
      const officeGet3 = await p3.get(firstList.candidates.find((x: any) => x.name === 'office'), {})
      emit(c3, 1, 'missing_omitted_and_dedup', {
        complete: firstList.complete,
        names: firstList.candidates.map((x: any) => x.name),
        warnCountAfterTwoLists: h3.warnings.length,
        preservesCrlf: officeGet3.content === 'Line 1.\r\nLine 2.',
        pptxHasNoDescWarn: h3.warnings.some(w => w.includes('office-pptx') && w.includes('has no description')),
        xlsxHasNoDescWarn: h3.warnings.some(w => w.includes('office-xlsx') && w.includes('has no description')),
      })

      const docxCand = firstList.candidates.find((x: any) => x.name === 'office-docx')
      await writeFile(join(missingRoot, 'office-docx', 'SKILL.md'), '---\ndescription: [unclosed\n---\n\nBroken.\n', 'utf8')
      const afterBreak = await p3.get(docxCand, {})
      const invCount = h3.getInvalidations()
      await writeFile(join(missingRoot, 'office-docx', 'SKILL.md'), '---\ndescription: recovered\n---\n\nRecovered.\n', 'utf8')
      const afterRecover = await p3.get(docxCand, {})
      emit(c3, 2, 'invalidate_and_recover', {
        afterBreakUndef: afterBreak === undefined,
        invCount,
        afterRecoverOk: afterRecover !== undefined && afterRecover.content.startsWith('Recovered.'),
      })
      console.log('CASE_PASS|' + c3)
    } finally {
      await rm(missingRoot, { recursive: true, force: true })
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
