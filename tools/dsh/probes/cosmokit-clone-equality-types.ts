declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import { clone, deepEqual } from './rc/vendor/cosmokit/src/types.ts'

interface Sample {
  a: number
  b?: string
}

const orig: Sample = { a: 1, b: 'hi' }
const copy: Sample = clone(orig)
const eqStrict: boolean = deepEqual(orig, copy, true)
const eqLoose: boolean = deepEqual(orig, copy)

// @ts-expect-error deepEqual third argument must be boolean | undefined
deepEqual(orig, copy, 'yes')

// @ts-expect-error clone return type preserves T, so string cannot receive Sample
const badAssign: string = clone(orig)

export { orig, copy, eqStrict, eqLoose, badAssign }
