import {
  abbreviateHomePath,
  absoluteFileAddress,
  fileAddressFor,
  fileMediaUrl,
  isAbsoluteWorkspacePath,
  parseFileAddress,
  pathPartsOf,
  relativizeToCwd,
  resolveWorkspacePath,
  sessionFileAddress,
  workspaceTitleOf,
} from '@deepseek-ai/dsh-util-workspace-path'

function emit(case_id: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: case_id, step, op, ...payload }))
}

function norm(v: unknown): unknown {
  return v === undefined ? null : v
}

function case1(): void {
  const id = 'case_1_v01_session_and_absolute_addresses'
  const s1 = sessionFileAddress('s 1', 'w/a b#c?.txt')
  const s2 = sessionFileAddress('s', '././../outside/a.txt')
  const a1 = absoluteFileAddress('C:\\w\\x.ts')
  const a2 = absoluteFileAddress('\\\\server\\share\\x.ts')
  emit(id, 1, 'build', { s1, s2, a1, a2 })
  emit(id, 2, 'parse', {
    ps1: norm(parseFileAddress(s1)),
    pa1: norm(parseFileAddress(a1)),
    pa2: norm(parseFileAddress(a2)),
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_v02_parse_edge_and_reject'
  emit(id, 1, 'parse_edge', {
    ok: norm(parseFileAddress('dsh-resource://file/session/s/dir/../a%3Fb%23c%25.txt?ignored=%E0%A4%A')),
    dec: norm(parseFileAddress('dsh-resource://file/session/s%2F1/%2e%2E/outside/a.txt')),
  })
  emit(id, 2, 'parse_reject', {
    bad1: norm(parseFileAddress('dsh-resource://file/session/s/%E0%A4%A')),
    bad2: norm(parseFileAddress('dsh-resource://file/absolute//')),
    bad3: norm(parseFileAddress('dsh-resource://File/session/s/a.txt')),
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_v03_path_and_display_helpers'
  const pp = pathPartsOf('C:\\work\\project\\notes.md')
  const ppRoot = pathPartsOf('/')
  emit(id, 1, 'resolve_and_abs', {
    isAbsPosix: isAbsoluteWorkspacePath('/a/b'),
    isAbsWin: isAbsoluteWorkspacePath('C:\\x\\a.ts'),
    isAbsRel: isAbsoluteWorkspacePath('src/a.ts'),
    res1: resolveWorkspacePath('/w', '././src/a.ts'),
    res2: resolveWorkspacePath('C:\\', 'src\\a.ts'),
    rel1: relativizeToCwd('/work/reports/r.pdf', '/work/'),
    rel2: relativizeToCwd('/work-other/r.txt', '/work'),
  })
  emit(id, 2, 'display', {
    home1: abbreviateHomePath('/Users/u/doc', '/Users/u'),
    home2: abbreviateHomePath('/Users/u2/a.ts', '/Users/u'),
    title: workspaceTitleOf('C:\\work\\project\\'),
    dir: pp.directory,
    name: pp.name,
    rootDir: ppRoot.directory,
    rootName: ppRoot.name,
  })
  console.log(`CASE_PASS|${id}`)
}

function case4(): void {
  const id = 'case_4_v04_file_address_for_and_media_url'
  emit(id, 1, 'address_for', {
    fa1: fileAddressFor('s', '/w', '/w/src/a.ts'),
    fa2: fileAddressFor('s', '/w', '/other/a.ts'),
    fa3: fileAddressFor('s', 'C:\\w', 'C:\\w\\x.ts'),
  })
  emit(id, 2, 'media_url', {
    m1: norm(fileMediaUrl('https://host/tools/dsh/', '/work/测试 文件#100%.png')),
    m2: norm(fileMediaUrl('dsh-app://app/index.html', 'C:\\work\\测试 文件.png')),
    m3: norm(fileMediaUrl('https://host/', '//host/image.png')),
    m4: norm(fileMediaUrl('dsh-app://shell/', '/work/image.png')),
    m5: norm(fileMediaUrl('https://host/', '/work/\n.png')),
  })
  console.log(`CASE_PASS|${id}`)
}

function main(): void {
  case1()
  case2()
  case3()
  case4()
  console.log('ALL_SPEC_PASS|4')
}

main()
