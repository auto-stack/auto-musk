// Static type probe for PLAN-172 (`@deepseek-ai/dsh-tool-fs-search` complete package).
import type {} from '@deepseek-ai/dsh-working-directory'
import type { Context } from '@deepseek-ai/cordis'
import type {
  GlobInput,
  GlobSample,
  GlobToolCaps,
  GrepInput,
  GrepToolCaps,
  Config,
} from './rc/packages/fs/tool-fs-search/src/index.ts'
import {
  GLOB_MAX_RESULTS,
  GLOB_VCS_EXCLUDES,
  GREP_MAX_LINE_BYTES,
  GREP_MAX_MATCHES,
  RAW_OUTPUT_MAX_BYTES,
  SEARCH_GRACE_MS,
  SEARCH_META_MAX_BYTES,
  SEARCH_STDERR_MAX_BYTES,
  SEARCH_TIMEOUT_MS,
  apply,
  applyGlobTool,
  applyGrepTool,
  buildGlobCommand,
  buildGrepCommand,
  formatGlobOutput,
  formatGrepMatches,
  formatGrepOutput,
  inject,
  name,
  parseGlobArgs,
  parseGrepArgs,
  parseGrepMatches,
  presentGlobCall,
  presentGlobResult,
  presentGrepCall,
  presentGrepResult,
  sampleAcrossTopLevel,
} from './rc/packages/fs/tool-fs-search/src/index.ts'

export function checkTypes(ctx: Context, cfg: Config) {
  const gi: GlobInput = parseGlobArgs({ pattern: '*.ts' })
  const gc: string[] = buildGlobCommand(gi)
  const gs: GlobSample = sampleAcrossTopLevel(['a.ts', 'b.ts'], 1)
  const gfmt: string = formatGlobOutput(gs, 2, undefined)
  const gri: GrepInput = parseGrepArgs({ pattern: 'foo', include: '*.{ts,tsx}' })
  const grc: string[] = buildGrepCommand(gri)
  const grm = parseGrepMatches('')
  const grf: string = formatGrepMatches(grm)
  const gro: string = formatGrepOutput({ items: grm, kept: 0, seen: 0, omitted: { kind: 'none' }, truncated: false }, undefined)
  const pc1 = presentGlobCall({ pattern: '*.ts', path: 'src' })
  const pc2 = presentGrepCall({ pattern: 'foo', path: 'src', include: '*.ts' })
  const pr1 = presentGlobResult({ pattern: '*.ts' }, { content: [], isError: false })
  const pr2 = presentGrepResult({ pattern: 'foo' }, { content: [], isError: false })
  const gcaps: GlobToolCaps = {
    sampleOverCapGlobResults: true,
    maxResults: GLOB_MAX_RESULTS,
    maxMetaBytes: SEARCH_META_MAX_BYTES,
    rawOutputMaxBytes: RAW_OUTPUT_MAX_BYTES,
    graceMs: SEARCH_GRACE_MS,
    stderrMaxBytes: SEARCH_STDERR_MAX_BYTES,
    timeoutMs: SEARCH_TIMEOUT_MS,
  }
  const rcaps: GrepToolCaps = {
    maxMatches: GREP_MAX_MATCHES,
    maxLineBytes: GREP_MAX_LINE_BYTES,
    maxMetaBytes: SEARCH_META_MAX_BYTES,
    rawOutputMaxBytes: RAW_OUTPUT_MAX_BYTES,
    graceMs: SEARCH_GRACE_MS,
    stderrMaxBytes: SEARCH_STDERR_MAX_BYTES,
    timeoutMs: SEARCH_TIMEOUT_MS,
  }
  return {
    name,
    inject,
    cfg,
    gc,
    gfmt,
    grc,
    grf,
    gro,
    pc1,
    pc2,
    pr1,
    pr2,
    gcaps,
    rcaps,
    GLOB_VCS_EXCLUDES,
    apply,
    applyGlobTool,
    applyGrepTool,
  }
}
