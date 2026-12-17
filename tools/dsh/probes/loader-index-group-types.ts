import { Context } from '@deepseek-ai/cordis'
import Loader, {
  Entry,
  EntryGroup,
  EntryTree,
  GlobalRealm,
  Group,
  LocalRealm,
  ModuleLoader,
  ModulePhase,
  interpolate,
  type EntryChange,
  type EntryOptions,
  type LoadResult,
  type ModuleRequest,
  type ResolveResult,
} from '@deepseek-ai/cordis-plugin-loader'
import { createResolve, type Resolve } from './rc/vendor/loader/src/resolve.ts'
import GroupPkg from '@deepseek-ai/cordis-plugin-group'

const ctx = new Context()
const _ldrCfg: Loader.Config = { baseUrl: 'file:///app/index.js' }
const _ldrIntercept: Loader.Intercept = { await: true }
ctx.intercept('loader', _ldrIntercept)
ctx.plugin(Loader, _ldrCfg)

const _g1: typeof Group = GroupPkg
const _modPhaseSrc: ModulePhase = ModulePhase.Source
const _modPhaseEval: ModulePhase = ModulePhase.Evaluation
const _mlCtor: typeof ModuleLoader = ModuleLoader
const _resRes: ResolveResult = { format: 'module', url: 'file:///a.mjs' }
const _loadRes: LoadResult = { format: 'module', source: 'export {}' }
const _modReq: ModuleRequest = { specifier: './a.mjs', phase: _modPhaseSrc }
const _resolvePromise: Promise<Resolve | undefined> = createResolve('file:///a.js')
const _interp = interpolate(ctx, '${{ 1 + 1 }}')
const _entCtor: typeof Entry = Entry
const _egCtor: typeof EntryGroup = EntryGroup
const _treeCtor: typeof EntryTree = EntryTree
const _lrealm: typeof LocalRealm = LocalRealm
const _grealm: typeof GlobalRealm = GlobalRealm
const _opts: EntryOptions = { id: 'a', name: 'mod', disabled: false, group: false }
const _chg: EntryChange | undefined = undefined

ctx.on('loader/volatile-update', (paths) => {
  const _first: readonly string[] | undefined = paths[0]
  void _first
})

const _used = [
  _ldrIntercept,
  _g1,
  _modPhaseEval,
  _mlCtor,
  _resRes,
  _loadRes,
  _modReq,
  _resolvePromise,
  _interp,
  _entCtor,
  _egCtor,
  _treeCtor,
  _lrealm,
  _grealm,
  _opts,
  _chg,
]
void _used

export type { Loader, ModuleLoader, Resolve, ResolveResult, LoadResult, ModuleRequest }
