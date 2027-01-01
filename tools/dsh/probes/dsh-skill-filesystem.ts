// Behavioral trace probe for PLAN-261 (`@deepseek-ai/dsh-skill-filesystem`).
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from './rc/vendor/cordis/src/index.ts'
import SkillRegistry from './rc/packages/skill/skill/src/index.ts'
import * as skillFs from './rc/packages/skill/skill-filesystem/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function main(): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), 'dsh-261-probe-'))
  try {
    // Case 1: constants & watch config validation
    let badStability = false
    try {
      const ctxErr = new Context()
      await ctxErr.plugin(SkillRegistry)
      ctxErr.skills.registerProvider(control => new skillFs.FileSystemSkillProvider(ctxErr, control, {
        watch: false,
        watchStabilityThresholdMs: 0,
        includeDefaultRoots: false,
      }))
      await ctxErr.fiber.dispose()
    } catch (e) {
      badStability = String(e).includes('watchStabilityThresholdMs must be a positive integer')
    }
    let badMaxProj = false
    try {
      const ctxErr2 = new Context()
      await ctxErr2.plugin(SkillRegistry)
      ctxErr2.skills.registerProvider(control => new skillFs.FileSystemSkillProvider(ctxErr2, control, {
        watch: false,
        watchMaxProjects: -1,
        includeDefaultRoots: false,
      }))
      await ctxErr2.fiber.dispose()
    } catch (e) {
      badMaxProj = String(e).includes('watchMaxProjects must be a positive integer')
    }
    emit('case_1_constants_and_config', 1, 'constants', {
      name: skillFs.name,
      injectLen: skillFs.inject.length,
      inject0: skillFs.inject[0],
    })
    emit('case_1_constants_and_config', 2, 'config_errors', { badStability, badMaxProj })
    console.log('CASE_PASS|case_1_constants_and_config')

    // Case 2: skill discovery, frontmatter parsing, invocation policy, and .system skip
    const projDir = join(root, 'proj')
    mkdirSync(join(projDir, '.git'), { recursive: true })
    const projSkillDir = join(projDir, '.dsh', 'skills', 'alpha')
    mkdirSync(projSkillDir, { recursive: true })
    writeFileSync(join(projSkillDir, 'SKILL.md'), [
      '---',
      'name: alpha-skill',
      'description: Alpha helper skill',
      'when-to-use: When alpha is needed',
      'disable-model-invocation: true',
      'user-invocable: yes',
      '---',
      'Alpha body content.',
      '',
    ].join('\n'))

    const dshHome = join(root, 'dsh-home')
    const sysSkillDir = join(dshHome, 'skills', '.system', 'hidden')
    mkdirSync(sysSkillDir, { recursive: true })
    writeFileSync(join(sysSkillDir, 'SKILL.md'), '---\nname: hidden-sys\ndescription: hidden\n---\nsecret\n')
    const userSkillDir = join(dshHome, 'skills', 'beta')
    mkdirSync(userSkillDir, { recursive: true })
    writeFileSync(join(userSkillDir, 'SKILL.md'), '---\nname: beta-skill\ndescription: Beta skill\n---\nBeta body.\n')

    const customDir = join(root, 'custom')
    mkdirSync(customDir, { recursive: true })
    writeFileSync(join(customDir, 'flat.md'), '---\nname: flat-skill\ndescription: Flat skill\nuser-invocable: false\n---\nFlat body.\n')

    const ctx = new Context()
    await ctx.plugin(SkillRegistry)
    let prov!: skillFs.FileSystemSkillProvider
    ctx.skills.registerProvider(control => {
      prov = new skillFs.FileSystemSkillProvider(ctx, control, {
        dshHome,
        agentsHome: join(root, 'agents-home'),
        customSkillDirs: [customDir],
        watch: false,
      })
      return prov
    })
    const listRes = await prov.list({ cwd: projDir })
    const cands = Array.isArray(listRes) ? listRes : listRes.candidates
    const names = cands.map(c => c.name).sort()
    const alpha = cands.find(c => c.name === 'alpha-skill')
    const flat = cands.find(c => c.name === 'flat-skill')
    const loaded = alpha ? await prov.get(alpha, { cwd: projDir }) : undefined
    emit('case_2_discovery_and_policy', 1, 'list_summary', {
      count: cands.length,
      names: names.join(','),
      hasHiddenSys: names.includes('hidden-sys'),
    })
    emit('case_2_discovery_and_policy', 2, 'invocation_and_body', {
      alphaRank: alpha?.rank ?? -1,
      alphaModelInvocable: alpha?.invocation.modelInvocable ?? false,
      alphaUserInvocable: alpha?.invocation.userInvocable ?? false,
      flatRank: flat?.rank ?? -1,
      flatUserInvocable: flat?.invocation.userInvocable ?? true,
      loadedHasBody: loaded?.content.includes('Alpha body content.') ?? false,
    })
    console.log('CASE_PASS|case_2_discovery_and_policy')

    // Case 3: legacy frontmatter key rejection & invalid skill name ignored
    const badRoot = join(root, 'bad-skills')
    mkdirSync(badRoot, { recursive: true })
    writeFileSync(join(badRoot, 'legacy.md'), '---\nname: legacy-skill\ndescription: Bad\nuserInvocable: false\n---\nbody\n')
    writeFileSync(join(badRoot, 'badname.md'), '---\nname: Bad_Name\ndescription: Bad name\n---\nbody\n')
    const ctx3 = new Context()
    await ctx3.plugin(SkillRegistry)
    let prov3!: skillFs.FileSystemSkillProvider
    ctx3.skills.registerProvider(control => {
      prov3 = new skillFs.FileSystemSkillProvider(ctx3, control, {
        includeDefaultRoots: false,
        customSkillDirs: [badRoot],
        watch: false,
      })
      return prov3
    })
    const res3 = await prov3.list({})
    const cands3 = Array.isArray(res3) ? res3 : res3.candidates
    const complete3 = Array.isArray(res3) ? true : res3.complete
    emit('case_3_errors_and_isolation', 1, 'legacy_and_bad_name', {
      count: cands3.length,
      complete: complete3,
    })
    emit('case_3_errors_and_isolation', 2, 'provider_name', {
      providerName: prov3.name,
    })
    await prov.dispose()
    await prov3.dispose()
    await ctx.fiber.dispose()
    await ctx3.fiber.dispose()
    console.log('CASE_PASS|case_3_errors_and_isolation')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  console.log('ALL_SPEC_PASS|3')
}

await main()
