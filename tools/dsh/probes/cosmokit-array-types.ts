import {
  contain,
  intersection,
  difference,
  union,
  deduplicate,
  remove,
  makeArray,
} from './rc/vendor/cosmokit/src/array.ts'

const nums: number[] = intersection([1, 2, 3], [2, 3, 4])
const strs: string[] = difference(['a', 'b'], [1, 'b'])
const combined: number[] = union([1, 2], [2, 3])
const unique: string[] = deduplicate(['x', 'x', 'y'])
const hasAll: boolean = contain([1, 2], [1])
const removed: boolean = remove([1, 2], 1)
const normalizedEmpty: number[] = makeArray<number>(null)
const normalizedOne: number[] = makeArray<number>(5)
const normalizedArr: number[] = makeArray<number>([5, 6])

// @ts-expect-error intersection<T> cannot be assigned to string[] when inputs are number[]
const badInter: string[] = intersection([1, 2], [2])

// @ts-expect-error deduplicate<T> preserves element type number
const badDedup: string[] = deduplicate([1, 2])

// @ts-expect-error remove<T> requires item of list element type T
const badRemove = remove([1, 2, 3], 'not-a-number')

// @ts-expect-error makeArray<number> rejects boolean element
const badMakeArray: number[] = makeArray<number>(false)

export { nums, strs, combined, unique, hasAll, removed, normalizedEmpty, normalizedOne, normalizedArr, badInter, badDedup, badRemove, badMakeArray }
