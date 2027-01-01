// Differential probe for PLAN-264 (`@deepseek-ai/dsh-tool-workspace-dependencies`).
import {
  name,
  apply,
  parsePrimaryRuntime,
  workspaceDependencyPaths,
} from './rc/packages/skill/tool-workspace-dependencies/src/index.ts'

const norm = (p: string) => p.replaceAll('\\', '/')

function case1() {
  const parsed = parsePrimaryRuntime({
    desktopVersion: '1.0.0',
    platform: 'linux',
    arch: 'x64',
    components: {
      python: '3.12.5',
      node: '22.1.0',
      pnpm: '10.0.0',
      numpy: '2.0.0',
      pandas: '2.2.0',
    },
  })
  let dupThrew = false
  try {
    parsePrimaryRuntime({
      desktopVersion: '1.0.0',
      platform: 'linux',
      arch: 'x64',
      python: '3.12.5',
      pythonPackages: { my_pkg: '1.0.0', 'My-Pkg': '1.0.0' },
    })
  } catch {
    dupThrew = true
  }
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_parse_and_normalize',
    step: 1,
    op: 'parse_and_normalize',
    pluginName: name,
    python: parsed.python,
    node: parsed.node ?? '',
    pnpm: parsed.pnpm ?? '',
    hasComponents: Object.prototype.hasOwnProperty.call(parsed, 'components'),
    dupThrew,
  })}`)
  console.log('CASE_PASS|case_1_parse_and_normalize')
}

function case2() {
  const pWin = workspaceDependencyPaths('/opt/rt', {
    desktopVersion: '1.0.0',
    platform: 'win32',
    arch: 'x64',
    python: '3.12.5',
    node: '22.1.0',
    pnpm: '10.0.0',
    pythonPackages: {},
  })
  const pLnx = workspaceDependencyPaths('/opt/rt', {
    desktopVersion: '1.0.0',
    platform: 'linux',
    arch: 'arm64',
    python: '3.11.9',
    pythonPackages: {},
  })
  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_paths_win32_and_posix',
    step: 1,
    op: 'paths_win32_and_posix',
    winPy: norm(pWin.python),
    winNode: norm(pWin.node ?? ''),
    winPnpm: norm(pWin.pnpm ?? ''),
    winSite: norm(pWin.pythonPackages),
    lnxPy: norm(pLnx.python),
    lnxSite: norm(pLnx.pythonPackages),
    lnxHasNode: Object.prototype.hasOwnProperty.call(pLnx, 'node'),
  })}`)
  console.log('CASE_PASS|case_2_paths_win32_and_posix')
}

function case3() {
  const regs: Array<{ name: string }> = []
  const ctx = {
    tools: { register: (t: { name: string }) => { regs.push(t) } },
    effect: () => undefined,
  }
  let relThrew = false
  try {
    apply(ctx as never, { source: 'relative/path' })
  } catch {
    relThrew = true
  }
  apply(ctx as never, { source: '/opt/payload' })
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_apply_and_validation',
    step: 1,
    op: 'apply_and_validation',
    relThrew,
    regCount: regs.length,
    toolName: regs[0]?.name ?? '',
  })}`)
  console.log('CASE_PASS|case_3_apply_and_validation')
}

case1()
case2()
case3()
console.log('ALL_SPEC_PASS|3')
