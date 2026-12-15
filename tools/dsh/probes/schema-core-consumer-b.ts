import Schema from '@deepseek-ai/schemastery'

export function allocateFromConsumerB() {
  const s = Schema.any()
  const { toString } = s
  const plainObj = Schema.resolve(undefined, Schema({ type: 'any' } as any), {})
  return {
    uid: s.uid,
    ownKeys: Object.keys(s),
    detachedStr: toString(),
    emptyResolveLen: plainObj.length,
  }
}
