// Behavioral trace probe for PLAN-187 (`@deepseek-ai/dsh-terminal-bash` Slice 1/2).
import { Config, DEFAULT_BASH_ARGS, DEFAULT_BASH_SHELL, DEFAULT_PWSH_ARGS, resolveConfig, validateConfig } from './rc/packages/terminal/terminal-bash/src/config.ts'
import { CONTROLLED_PROMPT, PROMPT_MARKER_PREFIX, TerminalSanitizer, normalizeTerminalText } from './rc/packages/terminal/terminal-bash/src/sanitize.ts'

function emit(caseId: string, step: number, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, op: caseId, step, ...fields })}`)
}

function captureErr(fn: () => unknown): string {
  try {
    fn()
    return 'NO_ERROR'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

function case1ConfigResolveAndValidate(): void {
  const cid = 'case_1_config_resolve_and_validate'
  const defaults = Config({})
  const bashResolved = resolveConfig(defaults)
  const pwshExplicit = resolveConfig({ ...defaults, shellDialect: 'pwsh', shellPath: '/usr/bin/pwsh', shellArgs: [] })
  emit(cid, 1, {
    defaultBashShell: DEFAULT_BASH_SHELL,
    defaultBashArgs: DEFAULT_BASH_ARGS,
    defaultPwshArgs: DEFAULT_PWSH_ARGS,
    bashDialect: bashResolved.shellDialect,
    bashPath: bashResolved.shellPath,
    bashArgs: bashResolved.shellArgs,
    pwshPath: pwshExplicit.shellPath,
    pwshArgs: pwshExplicit.shellArgs,
    rows: bashResolved.rows,
    cols: bashResolved.cols,
  })

  const okErr = captureErr(() => validateConfig(bashResolved))
  const emptyBackend = captureErr(() => validateConfig({ ...bashResolved, backendType: '' }))
  const emptyShell = captureErr(() => validateConfig({ ...bashResolved, shellPath: '' }))
  const badRows = captureErr(() => validateConfig({ ...bashResolved, rows: 0 }))
  const badPtg = captureErr(() => validateConfig({ ...bashResolved, promptTailGraceMs: -1 }))
  const badRead = captureErr(() => validateConfig({ ...bashResolved, maxReadBytes: bashResolved.scrollbackMaxBytes + 1 }))
  const badHandoff = captureErr(() => validateConfig({ ...bashResolved, handoffGraceMs: 10, pollIntervalMs: 50 }))
  const badTailGrace = captureErr(() => validateConfig({ ...bashResolved, promptTailGraceMs: 10, pollIntervalMs: 50 }))
  emit(cid, 2, {
    okErr,
    emptyBackend,
    emptyShell,
    badRows,
    badPtg,
    badRead,
    badHandoff,
    badTailGrace,
  })
  console.log(`CASE_PASS|${cid}`)
}

function case2SanitizerOscAndCsi(): void {
  const cid = 'case_2_sanitizer_osc_and_csi'
  const s1 = new TerminalSanitizer(1024)
  const c1 = s1.push('hi\x1b[31mred\x1b[0m\x1b]133;D;0\x07')
  const c2 = s1.push('dsh> ')
  const c3 = s1.push('out\r\n\x07done\r')
  const f1 = s1.flush()
  emit(cid, 1, {
    markerPrefix: PROMPT_MARKER_PREFIX,
    controlledPrompt: CONTROLLED_PROMPT,
    c1,
    c2,
    c3,
    f1,
  })

  const s2 = new TerminalSanitizer(1024)
  const p1 = s2.push('a\x1b]')
  const p2 = s2.push('133;D;7\x1b\\')
  const p3 = s2.push('tail')
  const f2 = s2.flush()
  emit(cid, 2, {
    p1,
    p2,
    p3,
    f2,
    norm: normalizeTerminalText('a\r\nb\rc\x07d'),
  })
  console.log(`CASE_PASS|${cid}`)
}

function case3SanitizerOverflowAndSplit(): void {
  const cid = 'case_3_sanitizer_overflow_and_split'
  const s1 = new TerminalSanitizer(4)
  const a1 = s1.push('x\x1b[12345')
  const a2 = s1.push('6789mAFTER')
  const f1 = s1.flush()
  emit(cid, 1, { a1, a2, f1 })

  const s2 = new TerminalSanitizer(4)
  const b1 = s2.push('\x1b]0;verylongtitle\x1b')
  const b2 = s2.push('\\OK')
  const b3 = s2.push('end\x1b[12')
  const f2 = s2.flush()
  emit(cid, 2, { b1, b2, b3, f2 })
  console.log(`CASE_PASS|${cid}`)
}

function main(): void {
  case1ConfigResolveAndValidate()
  case2SanitizerOscAndCsi()
  case3SanitizerOverflowAndSplit()
  console.log('ALL_SPEC_PASS|3')
}

main()
