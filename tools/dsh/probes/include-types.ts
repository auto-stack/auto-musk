import { Context } from '@deepseek-ai/cordis'
import Loader, { type EntryOptions } from '@deepseek-ai/cordis-plugin-loader'
import Include, {
  applyEntryPatches,
  ConfigFileError,
  entryListSchema,
  type PatchOptions,
} from '@deepseek-ai/cordis-plugin-include'

const ctx = new Context()
await ctx.plugin(Loader)

const cfg: Include.Config = {
  path: './root.json',
  initial: [{ id: 'a', name: 'cordis:example' }],
  patches: [{ id: 'a', disabled: false }],
  enableLogs: true,
}
const patchList: PatchOptions[] = [{ insert: [{ id: 'b', name: 'cordis:example' }] }]
const patched: EntryOptions[] = applyEntryPatches([], patchList, () => {})
const err = new ConfigFileError('read', './root.json', new Error('ENOENT'))
const inc = new Include(ctx, cfg)
const _schema: unknown = entryListSchema

const _used = [patched, err.stage, inc.filename, _schema]
void _used

export type { Include, ConfigFileError, PatchOptions }
