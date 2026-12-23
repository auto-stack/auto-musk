import { HarnessError } from '@deepseek-ai/dsh-llm'
import { Config } from './rc/packages/core/tool-executor-ptc/src/config.ts'
import {
  CodeResetFailedError,
  CodeRunFailedError,
  ToolCallLimitExceededError,
} from './rc/packages/core/tool-executor-ptc/src/errors.ts'
import {
  jsonSchemaToTs,
  renderToolsSdk,
  type ToolSdkSchema,
} from './rc/packages/core/tool-executor-ptc/src/ts-types.ts'
import {
  jsonSchemaToPy,
  renderToolsSdkPy,
} from './rc/packages/core/tool-executor-ptc/src/py-types.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function case1(): void {
  const id = 'case_1_v01_errors_and_config_schema'
  const lim = new ToolCallLimitExceededError(10, 11, 1024)
  const runErr = new CodeRunFailedError('boom')
  const rstErr = new CodeResetFailedError('reset-fail')
  emit(id, 1, 'error_classes', {
    lim_name: lim.name,
    lim_is_err: lim instanceof Error,
    lim_msg: lim.message,
    run_name: runErr.name,
    run_code: runErr.code,
    run_is_harness: runErr instanceof HarnessError,
    rst_name: rstErr.name,
    rst_code: rstErr.code,
    rst_is_harness: rstErr instanceof HarnessError,
  })

  const dflt = Config({})
  const custom = Config({ maxSubCallsPerMinute: 42, maxParallelSubCalls: 3 })
  let zeroErr = false
  try {
    Config({ maxSubCallsPerMinute: 0 })
  } catch {
    zeroErr = true
  }
  emit(id, 2, 'config_schema', {
    dflt_per_min: dflt.maxSubCallsPerMinute,
    dflt_par: dflt.maxParallelSubCalls,
    custom_per_min: custom.maxSubCallsPerMinute,
    custom_par: custom.maxParallelSubCalls,
    zero_err: zeroErr,
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_v02_ts_types_schema_and_sdk'
  const objSchema = {
    type: 'object',
    additionalProperties: false,
    required: ['path'],
    properties: {
      path: { type: 'string', description: 'File path */ end' },
      mode: { type: 'string', enum: ['r', 'w'] },
      'x-flag': { type: 'boolean' },
    },
  }
  const deepUnion = {
    oneOf: Array.from({ length: 12 }, (_, i) => ({ type: 'string', const: `v${i}` })),
  }
  emit(id, 1, 'json_schema_to_ts', {
    str: jsonSchemaToTs({ type: 'string' }),
    int_t: jsonSchemaToTs({ type: 'integer' }),
    lit: jsonSchemaToTs({ type: 'string', const: 'ok' }),
    arr_u: jsonSchemaToTs({ type: 'array', items: { oneOf: [{ type: 'string' }, { type: 'number' }] } }),
    open_empty: jsonSchemaToTs({ type: 'object' }),
    closed_empty: jsonSchemaToTs({ type: 'object', additionalProperties: false }),
    obj: jsonSchemaToTs(objSchema, 1),
    bad: jsonSchemaToTs({ type: 'bogus' }),
    deep_len: jsonSchemaToTs(deepUnion).length,
  })

  const bashSchema: ToolSdkSchema = {
    name: 'bash',
    description: 'Run shell command',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['command'],
      properties: { command: { type: 'string' } },
    },
    output: { type: 'string' },
  }
  const exoticSchema: ToolSdkSchema = {
    name: 'a-tool',
    description: 'Exotic */ tool',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: { type: 'null' },
  }
  const sdkFb = renderToolsSdk([bashSchema, exoticSchema], 'function-body')
  const sdkRepl = renderToolsSdk([bashSchema, exoticSchema], 'repl')
  const sdkEmpty = renderToolsSdk([], 'function-body')
  emit(id, 2, 'render_tools_sdk', {
    sdk_fb_eq_rev: sdkFb === renderToolsSdk([exoticSchema, bashSchema], 'function-body'),
    sdk_fb_has_ret: sdkFb.includes("return await tools.bash({ command: 'pwd' })"),
    sdk_repl_has_log: sdkRepl.includes("console.log(await tools.bash({ command: 'pwd' }))"),
    sdk_fb_has_exotic: sdkFb.includes('"a-tool"'),
    sdk_fb_len: sdkFb.length,
    sdk_repl_len: sdkRepl.length,
    sdk_empty_len: sdkEmpty.length,
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_v03_py_types_scalars_and_typeddict'
  let deepArr: Record<string, unknown> = { type: 'string' }
  for (let i = 0; i < 185; i++) deepArr = { type: 'array', items: deepArr }
  emit(id, 1, 'json_schema_to_py', {
    b_true: jsonSchemaToPy({ type: 'boolean', const: true }),
    b_false: jsonSchemaToPy({ type: 'boolean', const: false }),
    big_int: jsonSchemaToPy({ type: 'integer', const: 2 ** 60 }),
    big_e21: jsonSchemaToPy({ type: 'number', const: 1e21 }),
    obj_cf: jsonSchemaToPy({ type: 'object', properties: { a: { type: 'string' } } }),
    oneof_cf: jsonSchemaToPy({ oneOf: [{ type: 'object', properties: { a: { type: 'string' } } }, { type: 'null' }] }),
    bad: jsonSchemaToPy({ type: 'bogus' }),
    deep_has_any: jsonSchemaToPy(deepArr).includes('Any'),
  })

  const schemas: ToolSdkSchema[] = [
    {
      name: 'read_file',
      description: 'Read a file',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['path'],
        properties: {
          path: { type: 'string', description: 'Target path' },
          nested: {
            type: 'object',
            required: ['n'],
            properties: { n: { type: 'integer' } },
          },
        },
      },
      output: { type: 'object', additionalProperties: false, properties: {} },
    },
    {
      name: 'class',
      description: 'Reserved tool',
      parameters: { type: 'object', properties: { a: { type: 'string' } } },
      output: { type: 'string' },
    },
    {
      name: '_hidden',
      description: 'Underscore tool',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      output: { type: 'null' },
    },
  ]
  const sdk = renderToolsSdkPy(schemas)
  const subOnly = renderToolsSdkPy([schemas[1]!, schemas[2]!])
  emit(id, 2, 'render_tools_sdk_py', {
    has_async: sdk.includes('async def read_file(self, args: ReadFileArgs) -> ReadFileOutput:'),
    has_doc_indented: sdk.includes('        """Read a file"""'),
    has_nested_before: sdk.indexOf('class ReadFileArgsNested(TypedDict):') < sdk.indexOf('class ReadFileArgs(TypedDict):'),
    has_not_req: sdk.includes('nested: NotRequired[ReadFileArgsNested]'),
    has_open_comment: sdk.includes('# Additional keys beyond those declared are allowed.'),
    has_pass_empty: sdk.includes('class ReadFileOutput(TypedDict):\n    pass'),
    has_sub_reserved: sdk.includes('# tools["class"]('),
    has_sub_hidden: sdk.includes('# tools["_hidden"]('),
    sub_only_has_pass: subOnly.includes('class Tools(Protocol):\n    pass\n'),
    sdk_len: sdk.length,
  })
  console.log(`CASE_PASS|${id}`)
}

function case4(): void {
  const id = 'case_4_v04_py_types_unicode_and_escaping'
  const schemas: ToolSdkSchema[] = [
    {
      name: '路径',
      description: 'Line\u0000nul\u0007bell\t"q"\\end',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['路径', 'match'],
        properties: {
          '路径': { type: 'string' },
          match: { type: 'string' },
        },
      },
      output: { type: 'string' },
    },
    {
      name: 'ﬁeld',
      description: 'NFKC ligature',
      parameters: {
        type: 'object',
        properties: { 'ﬁeld': { type: 'string' } },
      },
      output: { type: 'string' },
    },
    {
      name: 'mangled',
      description: 'Double underscore field',
      parameters: {
        type: 'object',
        properties: { __token: { type: 'string' } },
      },
      output: { type: 'string' },
    },
    {
      name: 'dbg',
      description: 'Debug field',
      parameters: {
        type: 'object',
        properties: { __debug__: { type: 'string' } },
      },
      output: { type: 'string' },
    },
  ]
  const sdk = renderToolsSdkPy(schemas)
  emit(id, 1, 'unicode_and_nfkc_rules', {
    cjk_bare: sdk.includes('async def 路径(self, args: 路径Args) -> 路径Output:'),
    soft_kw_kept: sdk.includes('    match: str'),
    nfkc_tool_sub: sdk.includes('# tools["ﬁeld"]('),
    nfkc_field_degraded: sdk.includes('args: dict[str, Any]) -> str:'),
    mangled_degraded: sdk.includes('async def mangled(self, args: dict[str, Any]) -> str:'),
    debug_degraded: sdk.includes('async def dbg(self, args: dict[str, Any]) -> str:'),
    nul_escaped: sdk.includes('\\\\x00nul\\\\x07bell'),
    quote_escaped: sdk.includes('\\"q\\"\\\\end'),
  })

  const longA: ToolSdkSchema = {
    name: `tool_${'a'.repeat(130)}`,
    description: '',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: { type: 'string' },
  }
  const longB: ToolSdkSchema = {
    name: `tool_${'a'.repeat(131)}`,
    description: '',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: { type: 'string' },
  }
  const capSdk = renderToolsSdkPy([longA, longB])
  const emptySdk = renderToolsSdkPy([])
  emit(id, 2, 'capping_collisions_and_empty', {
    empty_eq: emptySdk.includes('from typing import Protocol\n'),
    empty_pass: emptySdk.includes('class Tools(Protocol):\n    pass\n'),
    has_cap_suffix2: capSdk.includes('2(TypedDict):'),
    cap_has_ellipsis: capSdk.includes(': ...'),
    cap_len: capSdk.length,
  })
  console.log(`CASE_PASS|${id}`)
}

function main(): void {
  case1()
  case2()
  case3()
  case4()
  console.log('ALL_SPEC_PASS|4')
}

main()
