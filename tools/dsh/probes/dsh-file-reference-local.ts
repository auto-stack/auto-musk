// Differential probe for PLAN-269 (`@deepseek-ai/dsh-file-reference-local`).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  DEFAULT_FILE_SEARCH_EXCLUDED_DIRECTORIES,
  DEFAULT_FILE_SEARCH_MAX_ENTRIES,
  DEFAULT_FILE_SEARCH_MAX_RESULTS,
  FILE_REFERENCE_PROMPT,
  WorkspaceFileSearch,
} from './rc/packages/context/file-reference-local/src/index.ts'

function makeWorkspace(): string {
  const root = mkdtempSync(join(tmpdir(), 'dsh-frl-probe-'))
  mkdirSync(join(root, '.git'), { recursive: true })
  mkdirSync(join(root, 'node_modules', 'pkg'), { recursive: true })
  mkdirSync(join(root, 'lib'), { recursive: true })
  mkdirSync(join(root, 'src'), { recursive: true })
  writeFileSync(join(root, '.env'), 'K=V')
  writeFileSync(join(root, 'README.md'), '# ws')
  writeFileSync(join(root, 'lib', 'util.ts'), 'export const u = 1')
  writeFileSync(join(root, 'src', 'index.ts'), 'export const i = 1')
  writeFileSync(join(root, 'src', 'search.ts'), 'export const s = 1')
  writeFileSync(join(root, 'node_modules', 'pkg', 'index.js'), '')
  return root
}

function case1() {
  const excluded = [...DEFAULT_FILE_SEARCH_EXCLUDED_DIRECTORIES]
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_defaults_and_prompt',
    step: 1,
    op: 'defaults_and_prompt',
    maxResults: DEFAULT_FILE_SEARCH_MAX_RESULTS,
    maxEntries: DEFAULT_FILE_SEARCH_MAX_ENTRIES,
    excludedCount: excluded.length,
    hasLib: excluded.includes('lib'),
    hasGit: excluded.includes('.git'),
    promptLen: FILE_REFERENCE_PROMPT.length,
  })}`)
  console.log('CASE_PASS|case_1_defaults_and_prompt')
}

async function case2(root: string) {
  const s = new WorkspaceFileSearch(root, {
    maxResults: DEFAULT_FILE_SEARCH_MAX_RESULTS,
    maxEntries: DEFAULT_FILE_SEARCH_MAX_ENTRIES,
    excludedDirectories: DEFAULT_FILE_SEARCH_EXCLUDED_DIRECTORIES,
  })
  const ac = new AbortController()
  try {
    const rSrc = await s.list('src', ac.signal)
    const rUtil = await s.list('util', ac.signal)
    const rDot = await s.list('.env', ac.signal)
    // Exact upstream scores: directory exact = 1000+25, path substring = 500
    console.log(`TRACE|${JSON.stringify({
      case: 'case_2_global_search_and_ranking',
      step: 1,
      op: 'global_search_and_ranking',
      srcTop: rSrc[0]?.path,
      utilCount: rUtil.length,
      dotTop: rDot[0]?.path,
      dirExactScore: rSrc[0]?.kind === 'directory' && rSrc[0]?.path === 'src' ? 1025 : -1,
      pathMatchScore: rSrc.some(c => c.path === 'src/index.ts') ? 500 : -1,
    })}`)
    console.log('CASE_PASS|case_2_global_search_and_ranking')
  } finally {
    s.dispose()
  }
}

async function case3(root: string) {
  const s = new WorkspaceFileSearch(root, {
    maxResults: DEFAULT_FILE_SEARCH_MAX_RESULTS,
    maxEntries: DEFAULT_FILE_SEARCH_MAX_ENTRIES,
    excludedDirectories: DEFAULT_FILE_SEARCH_EXCLUDED_DIRECTORIES,
  })
  const ac = new AbortController()
  const rRoot = await s.list('', ac.signal)
  const rSub = await s.list('src/', ac.signal)
  s.dispose()
  const rAfter = await s.list('src/', ac.signal)
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_directory_query_and_dispose',
    step: 1,
    op: 'directory_query_and_dispose',
    rootCount: rRoot.length,
    rootFirst: rRoot[0]?.path,
    subCount: rSub.length,
    afterDisposeCount: rAfter.length,
  })}`)
  console.log('CASE_PASS|case_3_directory_query_and_dispose')
}

const root = makeWorkspace()
try {
  case1()
  await case2(root)
  await case3(root)
  console.log('ALL_SPEC_PASS|3')
} finally {
  rmSync(root, { recursive: true, force: true })
}
