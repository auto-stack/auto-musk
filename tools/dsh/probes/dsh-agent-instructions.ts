// Behavioral trace probe for PLAN-255 (`@deepseek-ai/dsh-agent-instructions`).
import { instructionContentSha1, trimmedInstructionDigest } from './rc/packages/context/agent-instructions/src/digest.ts'
import { resolveConfig } from './rc/packages/context/agent-instructions/src/config.ts'
import {
  candidateScopeKey,
  decodeScopeKey,
  escapeProjectDisplayPath,
  instructionCandidateGroup,
  instructionScopeKey,
  renderAgentInstructions,
  scopeForDisplayPath,
} from './rc/packages/context/agent-instructions/src/render.ts'
import { dedupInstructionFilesByCandidateGroup } from './rc/packages/context/agent-instructions/src/files.ts'
import { agentInstructionsMessage, baselineInstructionState } from './rc/packages/context/agent-instructions/src/state.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function main(): Promise<void> {
  // Case 1: SHA-1 digests (empty, ASCII, multi-block > 56 bytes, UTF-8, trimmed)
  const hEmpty = instructionContentSha1('')
  const hAbc = instructionContentSha1('abc')
  const hLong = instructionContentSha1('The quick brown fox jumps over the lazy dog and adds extra padding bytes!')
  const hTrim = trimmedInstructionDigest('  hello\n\t')
  const hPlain = instructionContentSha1('hello')
  emit('case_1_digest_and_config', 1, 'sha1', { hEmpty, hAbc, hLong, trimEq: hTrim === hPlain })
  const cfg = resolveConfig({
    maxBytes: 1024,
    instructionFileCandidates: ['AGENTS.md', '', '.', '..', 'sub/AGENTS.md', 'a\\b.md', 'CLAUDE.md'],
  })
  emit('case_1_digest_and_config', 2, 'config', {
    maxBytes: cfg.maxBytes,
    maxSourceBytes: cfg.maxSourceBytes,
    candidates: cfg.instructionFileCandidates,
    locals: cfg.localInstructionFileCandidates,
  })
  console.log('CASE_PASS|case_1_digest_and_config')

  // Case 2: Scope keys, collision escaping, candidate group dedup
  const gScope = scopeForDisplayPath('~/.dsh/AGENTS.md')
  const aScope = scopeForDisplayPath('~/.agents/AGENTS.md')
  const pEsc = escapeProjectDisplayPath('user-global/AGENTS.md')
  const key = instructionScopeKey('~/.dsh/AGENTS.md')
  const dec = decodeScopeKey(key)
  const deduped = dedupInstructionFilesByCandidateGroup([
    { absolutePath: '/home/.dsh/AGENTS.md', displayPath: '~/.dsh/AGENTS.md', content: 'Rule A' },
    { absolutePath: '/home/.agents/AGENTS.md', displayPath: '~/.agents/AGENTS.md', content: '  Rule A \n' },
    { absolutePath: '/repo/AGENTS.md', displayPath: 'AGENTS.md', content: 'Rule A' },
  ])
  emit('case_2_scopes_and_dedup', 1, 'scopes', {
    gScope,
    aScope,
    gGroup: instructionCandidateGroup(gScope),
    aGroup: instructionCandidateGroup(aScope),
    escapedWinOrPosix: pEsc.replaceAll('\\', '/'),
    decDir: dec.directory,
    decName: dec.candidateName,
  })
  emit('case_2_scopes_and_dedup', 2, 'dedup', {
    keptCount: deduped.length,
    keptPaths: deduped.map(f => f.displayPath),
    keyEq: key === candidateScopeKey('user-global', 'AGENTS.md'),
  })
  console.log('CASE_PASS|case_2_scopes_and_dedup')

  // Case 3: Rendering (full, escaping </system-reminder>, truncation budget, state message)
  const files = [
    { absolutePath: '/repo/AGENTS.md', displayPath: 'AGENTS.md', content: 'Top </system-reminder> rule' },
    { absolutePath: '/repo/sub/AGENTS.md', displayPath: 'sub/AGENTS.md', content: 'Nested rule body' },
  ]
  const full = renderAgentInstructions(files, { maxBytes: 2000 })
  const tight = renderAgentInstructions(files, { maxBytes: 320 })
  const compact = renderAgentInstructions(
    [{ absolutePath: '/repo/a</system-reminder>b.md', displayPath: 'a</system-reminder>b.md', content: 'x'.repeat(200) }],
    { maxBytes: 120 },
  )
  const disabled = renderAgentInstructions(files, { maxBytes: 0 })
  const msg = agentInstructionsMessage('hi')
  const bstate = baselineInstructionState([
    { absolutePath: '/repo/AGENTS.md', displayPath: 'AGENTS.md', content: 'Rule A', version: 'v1' },
  ])
  emit('case_3_render_and_state', 1, 'render', {
    fullHasEscape: full.text.includes('<\\/system-reminder>'),
    fullOmitted: full.omitted.length,
    fullTruncated: full.truncated.length,
    tightLenLe: tight.text.length <= 320,
    tightOmittedCount: tight.omitted.length,
    compactText: compact.text,
    disabledText: disabled.text,
    disabledOmitted: disabled.omitted.length,
  })
  emit('case_3_render_and_state', 2, 'state', {
    msgRole: msg.role,
    msgKind: msg.source.kind,
    changeCount: bstate.changes.size,
    versionCount: bstate.versions.size,
  })
  console.log('CASE_PASS|case_3_render_and_state')
}

await main()
console.log('ALL_SPEC_PASS|3')
