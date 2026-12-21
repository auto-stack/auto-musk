import type { ChunkedList } from '@deepseek-ai/dsh-chunked-list'
import { appendChunkedList, chunkedListSchema, iterateChunkedList } from '@deepseek-ai/dsh-chunked-list'

const _h0: ChunkedList<number> | undefined = undefined
const _h1: ChunkedList<number> = appendChunkedList(_h0, 42)
const _vals: number[] = [...iterateChunkedList(_h1)]
type _SchemaFn = typeof chunkedListSchema
void [_vals]
type _Checks = [_SchemaFn]
