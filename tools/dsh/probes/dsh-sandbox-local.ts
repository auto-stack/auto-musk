// Behavioral trace probe for PLAN-199 (`@deepseek-ai/dsh-sandbox-local`).
import { Context } from './rc/vendor/cordis/src/index.ts'
import { SANDBOX_UNAVAILABLE, SandboxUnavailableError } from './rc/packages/sandbox/sandbox/src/index.ts'
import { LocalSandboxProvider } from './rc/packages/sandbox/sandbox-local/src/index.ts'
import { bwrapProfileArgs, landlockProfileArgs, seatbeltProfileArgs } from './rc/packages/sandbox/sandbox-local/src/profiles.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function main(): Promise<void> {
  // Case 1: profiles
  const ro = { mode: 'read-only' as const, workspaceRoot: '/ws' }
  const ww = { mode: 'workspace-write' as const, workspaceRoot: '/ws' }
  emit('case_1_profiles', 1, 'bwrap_and_landlock', {
    bwrapRo: bwrapProfileArgs(ro),
    bwrapWw: bwrapProfileArgs(ww),
    landlockRo: landlockProfileArgs(ro),
    landlockWw: landlockProfileArgs(ww),
  })
  emit('case_1_profiles', 2, 'seatbelt', {
    seatbeltRo: seatbeltProfileArgs(ro),
    seatbeltEscaped: seatbeltProfileArgs({ mode: 'read-only', workspaceRoot: '/a"b\\c' }),
  })
  console.log('CASE_PASS|case_1_profiles')

  // Case 2: config validation & runnerCommand override
  let sigWithoutCmd = false
  try {
    const c1 = new Context()
    new LocalSandboxProvider(c1, { runnerCommand: [], runnerFailureSignatures: ['err:'], probeTimeoutMs: 5000 })
  } catch { sigWithoutCmd = true }

  let cmdWithoutSig = false
  try {
    const c2 = new Context()
    new LocalSandboxProvider(c2, { runnerCommand: ['fake'], runnerFailureSignatures: [], probeTimeoutMs: 5000 })
  } catch { cmdWithoutSig = true }

  let multilineSig = false
  try {
    const c3 = new Context()
    new LocalSandboxProvider(c3, { runnerCommand: ['fake'], runnerFailureSignatures: ['bad\nsig'], probeTimeoutMs: 5000 })
  } catch { multilineSig = true }

  let zeroTimeout = false
  try {
    const c4 = new Context()
    new LocalSandboxProvider(c4, { runnerCommand: [], runnerFailureSignatures: [], probeTimeoutMs: 0 })
  } catch { zeroTimeout = true }

  emit('case_2_config_and_override', 1, 'config_validation', {
    sigWithoutCmd, cmdWithoutSig, multilineSig, zeroTimeout,
  })

  const ctx = new Context()
  const p = new LocalSandboxProvider(ctx, { runnerCommand: ['custom-run'], runnerFailureSignatures: ['custom-fail: '], probeTimeoutMs: 1000 })
  const res = await p.confine(['echo', 'hi'], ro)
  emit('case_2_config_and_override', 2, 'runner_override', {
    argv: res.argv,
    enforcement: res.enforcement,
    denialSignatures: res.denialSignatures,
    runnerFailureRules: res.runnerFailureRules,
  })
  await ctx.fiber.dispose()
  console.log('CASE_PASS|case_2_config_and_override')

  // Case 3: chain selection & fail-closed
  const cLinux = new Context()
  const pLinux = new LocalSandboxProvider(cLinux, { runnerCommand: [], runnerFailureSignatures: [], probeTimeoutMs: 1000 })
  pLinux.internals = {
    platform: 'linux',
    probeBwrap: () => false,
    probeLandlock: () => 'partial',
    landlockLauncher: '/bin/landlock-run',
  }
  const rLinux = await pLinux.confine(['ls'], ro)
  emit('case_3_chain_and_fail_closed', 1, 'linux_fallback_landlock', {
    argv: rLinux.argv,
    enforcement: rLinux.enforcement,
    denialSignatures: rLinux.denialSignatures,
  })
  await cLinux.fiber.dispose()

  const cNone = new Context()
  const pNone = new LocalSandboxProvider(cNone, { runnerCommand: [], runnerFailureSignatures: [], probeTimeoutMs: 1000 })
  pNone.internals = { platform: 'freebsd' }
  let unavailCode = ''
  let isUnavailErr = false
  try {
    await pNone.confine(['ls'], ro)
  } catch (e) {
    isUnavailErr = e instanceof SandboxUnavailableError
    unavailCode = (e as { code?: string }).code ?? ''
  }
  emit('case_3_chain_and_fail_closed', 2, 'unavailable_fail_closed', {
    isUnavailErr,
    codeMatched: unavailCode === SANDBOX_UNAVAILABLE,
  })
  await cNone.fiber.dispose()
  console.log('CASE_PASS|case_3_chain_and_fail_closed')
}

await main()
console.log('ALL_SPEC_PASS|3')
