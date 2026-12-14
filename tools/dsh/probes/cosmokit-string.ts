import assert from 'node:assert/strict'
import {
  capitalize,
  uncapitalize,
  camelCase,
  paramCase,
  snakeCase,
  camelize,
  hyphenate,
  formatProperty,
  trimSlash,
  sanitize,
} from './rc/vendor/cosmokit/src/string.ts'
import { defineProperty } from './rc/vendor/cosmokit/src/misc.ts'

function toCodeUnits(s: string): number[] {
  const out: number[] = []
  for (let i = 0; i < s.length; i += 1) {
    out.push(s.charCodeAt(i))
  }
  return out
}

function resolveLoggerName(
  explicitName: string | undefined,
  configName: string | undefined,
  fiberName: string,
): string {
  let name = explicitName
  name ??= configName
  name ??= hyphenate(fiberName)
  return name
}

function runCase1() {
  const c = 'case_1_v01_case_tokenize_and_camel'
  const tokenizeInputs = [
    '__HTTPServer2FA-',
    'x--a_B-c',
    '',
    '--__a___b--',
    'fooA',
    'XML',
    'v2Beta3D',
    '中文HTTPServer测试',
    'foo_',
    'HTTPServer',
    'a-b_c',
    'foo-1barBaz',
    'a_1_2B',
    '---___foo---___bar___---',
  ]
  const paramOut = tokenizeInputs.map(s => paramCase(s))
  const snakeOut = tokenizeInputs.map(s => snakeCase(s))
  const camelOut = tokenizeInputs.map(s => camelCase(s))

  assert.equal(paramCase('__HTTPServer2FA-'), 'http-server2-fa-')
  assert.equal(snakeCase('__HTTPServer2FA-'), 'http_server2_fa_')
  assert.equal(camelCase('x--a_B-c'), 'x-A_BC')

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'case_tokenize_and_camel',
        param: paramOut,
        snake: snakeOut,
        camel: camelOut,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase2() {
  const c = 'case_2_v02_utf16_capitalize_aliases_and_divergence'
  const capInputs = ['ßeta', '😀a', '\u{10428}a', '\u0301a', '', 'fooBar', '\uFB03a']
  const uncapInputs = ['İa', '😀A', '', 'FooBar']
  const loneUnitInputs: number[][] = [
    [0xd800, 97],
    [0xdc00, 97],
    [0xd800],
    [0xdc00],
    [0xd800, 45, 97, 95, 66],
    [0xdc00, 95, 120, 45, 89],
  ]

  assert.equal(capitalize('ßeta'), 'SSeta')
  assert.strictEqual(camelize, camelCase)
  assert.strictEqual(hyphenate, paramCase)
  assert.equal(camelize('x_y'), 'xY')
  assert.equal(hyphenate('AB'), 'ab')
  console.log(
    `TS_ALIAS_IDENTITY|camelize===camelCase:${camelize === camelCase},hyphenate===paramCase:${hyphenate === paramCase}`,
  )

  const aliasBehavior =
    camelize('x_y') === camelCase('x_y') &&
    hyphenate('AB') === paramCase('AB') &&
    camelize('__HTTPServer2FA-') === camelCase('__HTTPServer2FA-') &&
    hyphenate('__HTTPServer2FA-') === paramCase('__HTTPServer2FA-')

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'utf16_capitalize_and_uncapitalize',
        cap_str: capInputs.map(s => capitalize(s)),
        cap_units: capInputs.map(s => toCodeUnits(capitalize(s))),
        uncap_str: uncapInputs.map(s => uncapitalize(s)),
        uncap_units: uncapInputs.map(s => toCodeUnits(uncapitalize(s))),
        lone_cap_units: loneUnitInputs.map(u => toCodeUnits(capitalize(String.fromCharCode(...u)))),
        lone_uncap_units: loneUnitInputs.map(u => toCodeUnits(uncapitalize(String.fromCharCode(...u)))),
        lone_camel_units: loneUnitInputs.map(u => toCodeUnits(camelCase(String.fromCharCode(...u)))),
        lone_param_units: loneUnitInputs.map(u => toCodeUnits(paramCase(String.fromCharCode(...u)))),
        lone_snake_units: loneUnitInputs.map(u => toCodeUnits(snakeCase(String.fromCharCode(...u)))),
        alias_behavior: aliasBehavior,
        camelize_x_y: camelize('x_y'),
        camelCase_x_y: camelCase('x_y'),
        hyphenate_AB: hyphenate('AB'),
        paramCase_AB: paramCase('AB'),
        camelize_mixed: camelize('__foo-bar_baz'),
        hyphenate_mixed: hyphenate('__HTTPServer2FA-'),
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase3() {
  const c = 'case_3_v03_format_property_and_paths'
  const strKeys = ['foo', '$x', '_1', '', 'a.b', '123abc', 'a"b\nc\td\\e\u0007', '1.5', '0', '-0', 'NaN', 'Infinity', "a'b"]
  const numKeys = [
    0,
    -0,
    1.5,
    -42,
    -123.456,
    1e20,
    1e21,
    1.23e21,
    1e-6,
    1e-7,
    9.999999e-7,
    1e-21,
    1 / 3,
    NaN,
    Infinity,
    -Infinity,
    9007199254740991,
    -9007199254740991,
  ]
  const symX = Symbol('x')
  const symEmpty = Symbol()

  assert.equal(sanitize('/'), '')
  assert.equal(sanitize('a//'), '/a/')
  assert.equal(trimSlash('a///'), 'a//')

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'format_property_and_paths',
        fp_strs: strKeys.map(k => formatProperty(k)),
        fp_zero: formatProperty(0),
        fp_neg: formatProperty(-42),
        fp_nums: numKeys.map(n => formatProperty(n)),
        fp_sym_x: formatProperty(symX),
        fp_sym_empty: formatProperty(symEmpty),
        fp_syms_extra: [formatProperty(Symbol('')), formatProperty(Symbol('a"b'))],
        trim_slash: ['a///', '/', '', 'a', '/a/b/'].map(s => trimSlash(s)),
        sanitize: ['/', '', 'a//', 'a///', '/a/b/', 'foo'].map(s => sanitize(s)),
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase4() {
  const c = 'case_4_v04_logger_consumer_and_edge_cases'
  const loggerObj: Record<string, unknown> = {
    name: resolveLoggerName(undefined, undefined, 'My_Service2FA'),
  }
  const tracker = { ok: true }
  defineProperty(loggerObj, 'tracker', tracker)

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'logger_consumer_wiring',
        explicit: resolveLoggerName('customName', 'cfgName', 'HTTPServer'),
        config: resolveLoggerName(undefined, 'cfgName', 'HTTPServer'),
        fiber_http: resolveLoggerName(undefined, undefined, 'HTTPServer'),
        fiber_service: loggerObj.name,
        own_keys: Object.keys(loggerObj),
        tracker_ok: (loggerObj.tracker as { ok: boolean }).ok,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

runCase1()
runCase2()
runCase3()
runCase4()
console.log('ALL_SPEC_PASS|4')
