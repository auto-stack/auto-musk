declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import type { Plugin } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { equalExceptVolatile } from './rc/vendor/loader/src/config/diff.ts'
import {
  evaluate,
  interpolate,
  isJsExpr,
  type JsExpr,
} from './rc/vendor/loader/src/config/utils.ts'

const exprObj: JsExpr = { __jsExpr: 'host + ":" + port' }
const isExprFlag: boolean = isJsExpr(exprObj)
const evalResult: unknown = evaluate({ host: '127.0.0.1', port: 8080 }, exprObj.__jsExpr)
const interpResult: unknown = interpolate({ host: '127.0.0.1', port: 8080 }, { url: exprObj })

const cfgSchema: Plugin.Runtime['Config'] = Schema.object({
  title: Schema.string().volatile(),
  fixed: Schema.string(),
})

const diffOk: boolean = equalExceptVolatile(
  { title: 'a', fixed: 'same' },
  { title: 'b', fixed: 'same' },
  cfgSchema,
)

const _checkAll = [isExprFlag, evalResult, interpResult, diffOk]
void _checkAll
export type { JsExpr }
