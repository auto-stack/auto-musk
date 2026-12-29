import {
  createSnapshotStore,
  defineStore,
  notifySubscribers,
  shallowEqual,
  type EngineStoreHandle,
  type EngineStoreInstance,
  type ObservableSnapshot,
  type SnapshotStore,
  type StoreHandle,
  type StoreInstance,
  type StoreSpec,
} from './rc/packages/client/store/src/index.ts'

interface SampleState {
  count: number
  nested: { label: string }
}

const store: SnapshotStore<SampleState> = createSnapshotStore<SampleState>({
  count: 0,
  nested: { label: 'init' },
})
const obs: ObservableSnapshot<SampleState> = store
const snap: SampleState = obs.getSnapshot()
const unsub: () => void = obs.subscribe(() => {})
unsub()
store.update((draft) => {
  draft.count += 1
})
store.set(snap)

const spec: StoreSpec<SampleState, { inc: (d: SampleState, by: number) => void }> = {
  init: () => ({ count: 0, nested: { label: 'a' } }),
  persist: 'typecheck.sample',
  actions: {
    inc: (d, by: number) => { d.count += by },
  },
}
const handle: EngineStoreHandle<SampleState, typeof spec.actions> = defineStore(spec)
const baseHandle: StoreHandle<SampleState, typeof spec.actions> = handle
const inst: EngineStoreInstance<SampleState, typeof spec.actions> = handle.create('s1')
const baseInst: StoreInstance<SampleState, typeof spec.actions> = inst
inst.actions.inc(2)
baseInst.clearPersisted()

notifySubscribers([() => {}], 'typecheck')
const eq: boolean = shallowEqual({ a: 1 }, { a: 1 })
void baseHandle
void eq
