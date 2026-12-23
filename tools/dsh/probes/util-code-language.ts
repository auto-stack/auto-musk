import {
  CODE_HIGHLIGHT_EXTENSIONS,
  languageForPath,
  readLangHintForPath,
} from '@deepseek-ai/dsh-util-code-language'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function case1Extensions(): void {
  const id = 'case_1_v01_extensions_list_and_order'
  const exts = CODE_HIGHLIGHT_EXTENSIONS
  const unique = new Set(exts).size === exts.length
  const firstFive = exts.slice(0, 5)
  const lastFive = exts.slice(exts.length - 5)
  emit(id, 1, 'list', {
    length: exts.length,
    unique,
    first_five: firstFive,
    last_five: lastFive,
  })
  const allResolve = exts.every((ext) => languageForPath(`file.${ext}`) !== undefined)
  emit(id, 2, 'resolve_all', {
    all_resolve: allResolve,
    has_tsv: exts.includes('tsv'),
    has_lock: exts.includes('lock'),
  })
  console.log(`CASE_PASS|${id}`)
}

function case2LanguageForPath(): void {
  const id = 'case_2_v02_language_for_path_matrix'
  const samples = [
    'src/a.ts',
    'src/a.TSX',
    '/abs/module.mjs',
    'C:\\path\\X.PS1',
    'C:\\Proj\\Build.CMD',
    'dir\\sub\\Main.SCALA',
    '.env',
    'app.properties',
    'top.sv',
    'defs.svh',
    'main.tf',
    'build.gradle',
    'build.mk',
    'Makefile',
  ]
  const resolved = samples.map((p) => languageForPath(p) ?? null)
  emit(id, 1, 'positive', { resolved })

  const negatives = [
    '.gitignore',
    '/etc/hosts',
    'trailingdot.',
    'data.unknownext',
    'a.py.bak',
    '/dir.py/plain',
    'C:\\dir.ts\\plain',
    'foo.constructor',
    'foo.__proto__',
    'foo.toString',
    'foo.hasOwnProperty',
    'secret.pem',
    'secret.lock',
    'table.tsv',
  ]
  const negResolved = negatives.map((p) => languageForPath(p) ?? null)
  emit(id, 2, 'negative', { negatives: negResolved })
  console.log(`CASE_PASS|${id}`)
}

function case3ReadLangHints(): void {
  const id = 'case_3_v03_read_lang_hint_overrides'
  const samples = [
    'src/a.ts',
    'src/a.tsx',
    'src/a.mts',
    'src/a.js',
    'src/a.jsx',
    'src/a.jsonc',
    'src/a.cc',
    'src/a.sh',
    'src/a.kt',
    'README.md',
    'page.htm',
    'build.ps1',
    '.env',
    'paper.tex',
    'nomad.hcl',
    'main.tf',
    'terraform.tfvars',
    'build.gradle',
    'build.groovy',
  ]
  const hints = samples.map((p) => readLangHintForPath(p) ?? null)
  emit(id, 1, 'hints', { hints })

  const negs = ['.gitignore', '/etc/hosts', 'trailingdot.', 'data.unknownext', 'foo.constructor']
  const negHints = negs.map((p) => readLangHintForPath(p) ?? null)
  emit(id, 2, 'negative', { negs: negHints })
  console.log(`CASE_PASS|${id}`)
}

function case4Invariants(): void {
  const id = 'case_4_v04_table_invariants'
  const shortValues = [
    'ts', 'js', 'sh', 'fish', 'json', 'csv', 'py', 'rb', 'go', 'rs', 'java', 'c', 'cpp',
    'cs', 'kotlin', 'swift', 'php', 'yaml', 'toml', 'ini', 'env', 'log', 'diff', 'http',
    'md', 'mdx', 'rst', 'tex', 'bib', 'adoc', 'html', 'css', 'scss', 'less', 'sql', 'xml',
    'lua', 'bat', 'ps1', 'r', 'jl', 'dart', 'scala', 'clj', 'erl', 'ex', 'hs', 'fs', 'vb',
    'pl', 'v', 'sv', 'graphql', 'proto', 'hcl', 'nix', 'vue', 'svelte', 'make', 'cmake',
    'groovy', 'tsx', 'jsx', 'tf', 'tfvars', 'gradle',
  ]
  const allowed = new Set(shortValues)
  const exts = CODE_HIGHLIGHT_EXTENSIONS
  const allHintsAllowed = exts.every((ext) => {
    const h = readLangHintForPath(`file.${ext}`)
    return h !== undefined && allowed.has(h)
  })
  emit(id, 1, 'allowed', { all_hints_allowed: allHintsAllowed, count: exts.length })

  const mismatchCount = exts.filter((ext) => {
    const l = languageForPath(`file.${ext}`)
    const h = readLangHintForPath(`file.${ext}`)
    return (l === undefined) !== (h === undefined)
  }).length
  const samplePairs = ['dir/x.foo.TS', 'C:\\a.b\\c.PYI', 'file.MAKEFILE', 'x.d.ipynb'].map((p) => [
    languageForPath(p) ?? null,
    readLangHintForPath(p) ?? null,
  ])
  emit(id, 2, 'pairs', { mismatch_count: mismatchCount, sample_pairs: samplePairs })
  console.log(`CASE_PASS|${id}`)
}

case1Extensions()
case2LanguageForPath()
case3ReadLangHints()
case4Invariants()
console.log('ALL_SPEC_PASS|4')
