import { Context } from '@deepseek-ai/cordis'
import { Entry, type EntryOptions } from './rc/vendor/loader/src/config/entry.ts'
import { EntryGroup, Group } from './rc/vendor/loader/src/config/group.ts'
import isolate, { GlobalRealm, LocalRealm, Realm } from './rc/vendor/loader/src/config/isolate.ts'
import { type EntryChange, EntryTree } from './rc/vendor/loader/src/config/tree.ts'

class MemoryTree extends EntryTree {
  changes: EntryChange[] = []
  commit(change: EntryChange): void {
    this.changes.push(change)
  }
}

const _ctx = new Context()
const _tree: EntryTree = new MemoryTree(_ctx)
const _root: EntryGroup = _tree.root
const _key: symbol = Entry.key
const _gkey: symbol = EntryGroup.key
const _sep: string = EntryTree.sep
const _gctor: typeof Group = Group
const _lrealm: typeof LocalRealm = LocalRealm
const _grealm = new GlobalRealm('shared')
const _rbase: typeof Realm = Realm
const _isoFn: (ctx: Context) => void = isolate
const _opts: EntryOptions = { id: 'a', name: 'cordis:demo', disabled: false, group: false }

const _used = [_root, _key, _gkey, _sep, _gctor, _lrealm, _grealm, _rbase, _isoFn, _opts]
void _used
export type { EntryOptions, EntryChange }
