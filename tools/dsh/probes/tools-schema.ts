import {
  APPROVAL_CANCELLED,
  APPROVAL_ERROR_NAME,
  APPROVAL_REJECTED,
  APPROVAL_UNAVAILABLE,
  TOOL_CONTEXT_UNAVAILABLE,
} from './rc/packages/core/tools/src/error-codes.ts'
import {
  RUN_CODE_NAME,
  TOOL_ABORTED,
  TOOL_ABORTED_BEFORE_DISPATCH,
  ToolActivationError,
  ToolContextUnavailableError,
  ToolNotFoundError,
  ToolOutputError,
} from './rc/packages/core/tools/src/contracts.ts'
import {
  ToolBatchExecutionError,
  ToolExecutorUnavailableError,
} from './rc/packages/core/tools/src/executor.ts'
import {
  JsonSchemaError,
  assertObjectJsonSchema,
  assertSupportedJsonSchema,
  isJsonSchemaRecord,
  isPlainJsonArray,
  isPlainJsonRecord,
  validateJsonSchemaValue,
} from './rc/packages/core/tools/src/json-schema.ts'
import {
  defineTool,
  parameterSchemaSpecToJsonSchema,
  projectToolSchema,
  validateArgs,
  valueSchemaSpecToJsonSchema,
} from './rc/packages/core/tools/src/schema.ts'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function captureErrInfo(fn: () => unknown): { name: string; code: string | null; message: string; violations: string[] | null } {
  try {
    fn()
    return { name: 'NONE', code: null, message: 'DID_NOT_THROW', violations: null }
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string; violations?: string[] }
    return {
      name: e.name ?? 'Error',
      code: typeof e.code === 'string' ? e.code : null,
      message: e.message ?? String(err),
      violations: Array.isArray(e.violations) ? e.violations : null,
    }
  }
}

async function captureAsyncErrInfo(p: Promise<unknown>): Promise<{ name: string; code: string | null; message: string; violations: string[] | null }> {
  try {
    await p
    return { name: 'NONE', code: null, message: 'DID_NOT_THROW', violations: null }
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string; violations?: string[] }
    return {
      name: e.name ?? 'Error',
      code: typeof e.code === 'string' ? e.code : null,
      message: e.message ?? String(err),
      violations: Array.isArray(e.violations) ? e.violations : null,
    }
  }
}

function case1(): void {
  const c = 'case_1_v01_error_codes_contracts_and_executor_errors'
  trace(c, 1, 'error_code_constants', {
    approvalErrorName: APPROVAL_ERROR_NAME,
    approvalRejected: APPROVAL_REJECTED,
    approvalCancelled: APPROVAL_CANCELLED,
    approvalUnavailable: APPROVAL_UNAVAILABLE,
    toolContextUnavailable: TOOL_CONTEXT_UNAVAILABLE,
    runCodeName: RUN_CODE_NAME,
    toolAborted: TOOL_ABORTED,
    toolAbortedBeforeDispatch: TOOL_ABORTED_BEFORE_DISPATCH,
  })

  const eAct = new ToolActivationError('grep', new Error('boom'))
  const eNf1 = new ToolNotFoundError('missing')
  const eNf2 = new ToolNotFoundError('hidden', 'use run_code')
  const eCtx = new ToolContextUnavailableError('need agent', { cause: new Error('no-agent') })
  const eOut = new ToolOutputError('calc', ['bad type', 'missing x'])
  const partial = { results: [], additionalContexts: [], concluded: false }
  const eBatch = new ToolBatchExecutionError(new Error('inner'), partial)
  const eExec = new ToolExecutorUnavailableError()

  trace(c, 2, 'error_classes', {
    act: { name: eAct.name, code: eAct.code, msg: eAct.message, hasCause: eAct.cause instanceof Error },
    nf1: { name: eNf1.name, code: eNf1.code, msg: eNf1.message },
    nf2: { name: eNf2.name, code: eNf2.code, msg: eNf2.message },
    ctx: { name: eCtx.name, code: eCtx.code, msg: eCtx.message, hasCause: eCtx.cause instanceof Error },
    out: { name: eOut.name, code: eOut.code, msg: eOut.message, violations: eOut.violations },
    batch: { name: eBatch.name, msg: eBatch.message, hasCause: eBatch.cause instanceof Error, concluded: eBatch.partial.concluded },
    exec: { name: eExec.name, code: eExec.code, msg: eExec.message },
  })
  console.log(`CASE_PASS|${c}`)
}

function case2(): void {
  const c = 'case_2_v02_json_schema_subset_and_record_guards'
  const nullProto = Object.create(null) as Record<string, unknown>
  nullProto.type = 'string'
  const withHidden = { type: 'string' }
  Object.defineProperty(withHidden, 'hidden', { value: 1, enumerable: false })
  const sparse = [1, , 3]

  trace(c, 1, 'record_and_array_guards', {
    plainObj: isPlainJsonRecord({ a: 1 }),
    plainNullProto: isPlainJsonRecord(nullProto),
    plainArr: isPlainJsonRecord([]),
    schemaRecOk: isJsonSchemaRecord({ type: 'string' }),
    schemaRecHidden: isJsonSchemaRecord(withHidden),
    plainJsonArrOk: isPlainJsonArray([1, 2, 3]),
    plainJsonArrSparse: isPlainJsonArray(sparse),
  })

  const okObj = captureErrInfo(() => assertObjectJsonSchema({ type: 'object', properties: { a: { type: 'string' } }, required: ['a'], additionalProperties: false }))
  const nonObjRoot = captureErrInfo(() => assertObjectJsonSchema({ type: 'string' }))
  const badBoth = captureErrInfo(() => assertSupportedJsonSchema({ type: 'string', oneOf: [{ type: 'string' }, { type: 'number' }] }))
  const badEnum = captureErrInfo(() => assertSupportedJsonSchema({ type: 'integer', enum: [1, 1.5], const: 2 }))
  const badReq = captureErrInfo(() => assertSupportedJsonSchema({ type: 'object', properties: { a: { type: 'string' } }, required: ['missing'] }))
  const circ: Record<string, unknown> = { type: 'object' }
  circ.properties = { self: circ }
  const badCirc = captureErrInfo(() => assertSupportedJsonSchema(circ))

  trace(c, 2, 'assert_subset_and_violations', {
    okObjName: okObj.name,
    nonObjRoot,
    badBoth,
    badEnum,
    badReq,
    badCirc,
  })
  console.log(`CASE_PASS|${c}`)
}

function case3(): void {
  const c = 'case_3_v03_json_schema_value_validation_and_oneof'
  const objSchema = {
    type: 'object' as const,
    properties: {
      name: { type: 'string' as const, enum: ['alpha', 'beta'] },
      count: { type: 'integer' as const },
      ratio: { type: 'number' as const },
    },
    required: ['name'],
    additionalProperties: false,
  }
  const vOk = validateJsonSchemaValue(objSchema, { name: 'alpha', count: 3, ratio: 1.5 }, 'val')
  const vBad = validateJsonSchemaValue(objSchema, { name: 'gamma', count: 2.5, ratio: -0, extra: true }, 'val')
  const vMiss = validateJsonSchemaValue(objSchema, {}, '')

  trace(c, 1, 'object_and_scalar_validation', {
    vOk,
    vBad,
    vMiss,
  })

  const unionSchema = {
    oneOf: [
      { type: 'string' as const },
      { type: 'number' as const },
    ],
  }
  const uMatch1 = validateJsonSchemaValue(unionSchema, 'hi', 'u')
  const uMatch0 = validateJsonSchemaValue(unionSchema, true, 'u')
  const overlapSchema = {
    oneOf: [
      { type: 'number' as const },
      { type: 'integer' as const },
    ],
  }
  const uMatch2 = validateJsonSchemaValue(overlapSchema, 4, 'u')
  const arrSchema = { type: 'array' as const, items: { type: 'string' as const, const: 'ok' } }
  const aBad = validateJsonSchemaValue(arrSchema, ['ok', 'no'], 'arr')

  trace(c, 2, 'oneof_and_array_validation', {
    uMatch1,
    uMatch0,
    uMatch2,
    aBad,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_schema_dsl_validate_args_and_define_tool'
  const valSchema = valueSchemaSpecToJsonSchema({ type: 'array', items: { type: 'json' } })
  const paramSchema = parameterSchemaSpecToJsonSchema({
    query: { type: 'string', required: true, description: 'search text' },
    limit: { type: 'integer' },
  })
  const dslErr = captureErrInfo(() => valueSchemaSpecToJsonSchema({ type: 'object' } as never))
  const argErrs = validateArgs({ query: { type: 'string', required: true } }, { query: 123 })
  const argOk = validateArgs({ query: { type: 'string', required: true } }, { query: 'hello' })

  trace(c, 1, 'compile_dsl_and_validate_args', {
    valSchema,
    paramSchema,
    dslErr,
    argErrs,
    argOk,
  })

  const tool = defineTool({
    name: 'echo',
    description: 'Echo text',
    deferLoading: true,
    timeoutMs: 500,
    parameters: { text: { type: 'string', required: true } },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    isConcurrencySafe: args => args.text.length < 10,
    presentCall: args => ({ card: 'generic', title: args.text }),
    execute: async args => args.text.toUpperCase(),
  })
  const badTimeout = captureErrInfo(() => defineTool({
    name: 'bad',
    description: 'bad',
    timeoutMs: -1,
    parameters: {},
    output: { schema: { type: 'null' }, render: () => [] },
    execute: async () => null,
  }))
  const execOk = await tool.execute({ text: 'hi' }, {} as never)
  const execErr = await captureAsyncErrInfo(tool.execute({ text: 42 }, {} as never))
  const safeBad = tool.isConcurrencySafe?.({ text: 42 }) ?? null
  const viewBad = tool.presentCall?.({ text: 42 }) === undefined
  const projected = projectToolSchema(tool, true)
  const detached = projected.parameters !== tool.parameters

  trace(c, 2, 'define_tool_and_project_schema', {
    badTimeout,
    execOk,
    execErr,
    safeBad,
    viewBad,
    projected,
    detached,
  })
  console.log(`CASE_PASS|${c}`)
}

async function main(): Promise<void> {
  case1()
  case2()
  case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main()
