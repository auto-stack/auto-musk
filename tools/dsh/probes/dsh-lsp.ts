// Behavioral trace probe for PLAN-162 (`@deepseek-ai/dsh-lsp`).
import { Context } from '@deepseek-ai/cordis'
import Lsp, {
  finalExtension,
  LspError,
  LspProviderId,
  type LspProvider,
  type LspProviderQuery,
  type LspQueryResult,
} from '@deepseek-ai/dsh-lsp'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeProvider(
  id: string,
  extensionToLanguage: Record<string, string>,
  result: LspQueryResult,
): LspProvider & { seen: LspProviderQuery[]; seenHasSignal: boolean[] } {
  const seen: LspProviderQuery[] = []
  const seenHasSignal: boolean[] = []
  return {
    id: LspProviderId(id),
    extensionToLanguage,
    seen,
    seenHasSignal,
    query(request, signal) {
      seen.push(request)
      seenHasSignal.push(signal !== undefined)
      return Promise.resolve(result)
    },
  }
}

function captureCode(fn: () => unknown): string | null {
  try {
    fn()
    return null
  } catch (err) {
    return err instanceof LspError ? err.code : String(err)
  }
}

async function captureAsyncCode(fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await fn()
    return null
  } catch (err) {
    return err instanceof LspError ? err.code : String(err)
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_final_extension_and_error'
  const results = {
    upperTs: finalExtension('src/Foo.TS'),
    doubleDot: finalExtension('a/b/foo.d.ts'),
    winSlash: finalExtension('C:\\proj\\Main.CS'),
    noExt: finalExtension('Makefile'),
    dotfile: finalExtension('.bashrc'),
    dirDot: finalExtension('dir.d/file'),
  }
  const err = new LspError('boom', 'LSP_UNAVAILABLE')
  emit(cid, 1, 'extensions', results)
  emit(cid, 2, 'error_and_brand', {
    name: err.name,
    code: err.code,
    message: err.message,
    branded: LspProviderId('ts-id'),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_registration_validation_and_atomicity'
  const ctx = new Context()
  await ctx.plugin(Lsp)
  const lsp = ctx.lsp as Lsp
  const emptyResult: LspQueryResult = { kind: 'locations', locations: [], resolvedWorkspaceUri: 'file:///ws' }

  const emptyIdCode = captureCode(() => lsp.registerProvider(makeProvider('   ', { '.ts': 'typescript' }, emptyResult)))
  const noExtCode = captureCode(() => lsp.registerProvider(makeProvider('ts', {}, emptyResult)))
  const badExtCode = captureCode(() => lsp.registerProvider(makeProvider('ts', { '.tar.gz': 'archive' }, emptyResult)))
  const emptyLangCode = captureCode(() => lsp.registerProvider(makeProvider('ts', { '.ts': '  ' }, emptyResult)))
  const intraDupCode = captureCode(() => lsp.registerProvider(makeProvider('ts', { '.ts': 'typescript', TS: 'ts2' }, emptyResult)))

  lsp.registerProvider(makeProvider('ts', { '.ts': 'typescript' }, emptyResult))
  const dupIdCode = captureCode(() => lsp.registerProvider(makeProvider('ts', { '.tsx': 'typescriptreact' }, emptyResult)))
  const dupExtCode = captureCode(() => lsp.registerProvider(makeProvider('other', { '.ts': 'other-lang' }, emptyResult)))
  const atomicConflictCode = captureCode(() => lsp.registerProvider(makeProvider('py-ts', { '.py': 'python', '.ts': 'x' }, emptyResult)))
  const pyAfterRollbackCode = await captureAsyncCode(() => lsp.query({
    operation: 'goToDefinition',
    filePath: 'a.py',
    position: { line: 0, character: 0 },
    workspaceRoot: '/ws',
  }))

  emit(cid, 1, 'validation_codes', {
    emptyIdCode,
    noExtCode,
    badExtCode,
    emptyLangCode,
    intraDupCode,
  })
  emit(cid, 2, 'conflict_and_rollback', {
    dupIdCode,
    dupExtCode,
    atomicConflictCode,
    pyAfterRollbackCode,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_routing_signal_and_dispose'
  const ctx = new Context()
  await ctx.plugin(Lsp)
  const lsp = ctx.lsp as Lsp
  const hoverResult: LspQueryResult = { kind: 'hover', hover: { contents: 'docs' } }
  const locResult: LspQueryResult = { kind: 'locations', locations: [], resolvedWorkspaceUri: 'file:///ws' }

  const tsProvider = makeProvider('multi', { TS: 'typescript', '.tsx': 'typescriptreact' }, hoverResult)
  const pyProvider = makeProvider('py', { '.py': 'python' }, locResult)
  const disposeMulti = lsp.registerProvider(tsProvider)
  lsp.registerProvider(pyProvider)

  const pyRes = await lsp.query({
    operation: 'goToDefinition',
    filePath: 'src/app.PY',
    position: { line: 2, character: 4 },
    workspaceRoot: '/ws',
  })
  const tsRes = await lsp.query({
    operation: 'hover',
    filePath: 'src/index.ts',
    position: { line: 1, character: 3 },
    workspaceRoot: '/ws',
  }, new AbortController().signal)

  disposeMulti()
  const tsAfterDispose = await captureAsyncCode(() => lsp.query({
    operation: 'hover',
    filePath: 'src/index.ts',
    position: { line: 1, character: 3 },
    workspaceRoot: '/ws',
  }))
  const tsxAfterDispose = await captureAsyncCode(() => lsp.query({
    operation: 'hover',
    filePath: 'src/app.tsx',
    position: { line: 0, character: 0 },
    workspaceRoot: '/ws',
  }))
  const reregisterCode = captureCode(() => lsp.registerProvider(makeProvider('multi', { '.ts': 'typescript' }, locResult)))

  emit(cid, 1, 'routing_results', {
    pyRes,
    tsRes,
    pySeen: pyProvider.seen,
    tsSeen: tsProvider.seen,
    tsHasSignal: tsProvider.seenHasSignal,
  })
  emit(cid, 2, 'dispose_and_reregister', {
    tsAfterDispose,
    tsxAfterDispose,
    reregisterCode,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
