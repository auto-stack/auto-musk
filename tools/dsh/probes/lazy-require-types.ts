import { createLazyRequire } from './rc/packages/util/lazy-require/src/index.ts'

export function checkSignatures(): void {
  const fn1: () => { value: number } = createLazyRequire<{ value: number }>('./a.cjs', import.meta.url)
  const fn2: () => unknown = createLazyRequire<unknown>('./b.cjs', new URL(import.meta.url))
  void [fn1, fn2]
}
