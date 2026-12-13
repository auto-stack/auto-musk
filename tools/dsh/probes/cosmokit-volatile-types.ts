import type { Volatile, VolatileSnapshot } from './rc/vendor/cosmokit/src/volatile.ts'

interface SampleCfg {
  title: string
  nested: { count: number }
  optional?: string
}

const snap: VolatileSnapshot<SampleCfg> = {
  title: 'hello',
  nested: { count: 1 },
}

const readTitle: string = snap.title
const readCount: number = snap.nested.count

// @ts-expect-error VolatileSnapshot root property is readonly
snap.title = 'mutated'

// @ts-expect-error VolatileSnapshot nested object property is recursively readonly
snap.nested.count = 2

declare const vRef: Volatile<SampleCfg>
const currentTitle: string = vRef.get().title
const currentOpt: string | undefined = vRef.get().optional

// @ts-expect-error Volatile snapshot returned from .get() is readonly
vRef.get().nested.count = 3

// @ts-expect-error Public Volatile<T> interface does not expose a write method
vRef.set({ title: 'bad', nested: { count: 0 } })

export { readTitle, readCount, currentTitle, currentOpt }
