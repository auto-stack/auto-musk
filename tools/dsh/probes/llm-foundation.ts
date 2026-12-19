import assert from 'node:assert/strict'
import Schema from '@deepseek-ai/schemastery'
import { MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout'
import {
  ACCOUNT_QUOTA_EXCEEDED_CODE,
  APP_IDENTITY,
  attributionHeaders,
  CONTEXT_WINDOW_EXCEEDED_CODE,
  EMPTY_RESPONSE_CODE,
  errorChain,
  IMAGE_OFFLOAD_REQUIRED_CODE,
  INVALID_CREDENTIAL_CODE,
  isContextWindowExceededError,
  isHarnessError,
  isQuotaExceededError,
  LLM_FAILURE_CODES,
  LlmAttemptId,
  MessageId,
  normalizeApiKey,
  ProviderRequestId,
  QUOTA_EXCEEDED_CODE,
  ReasoningEffortId,
  resolveRetryPolicy,
  RETRY_CODE_CHOICES,
  RetryPolicySchema,
  ToolCallId,
  userAgent,
  type AppIdentity,
  type RetryPolicyConfig,
} from '@deepseek-ai/dsh-llm'
import { normalizeLlmFailure } from './rc/packages/llm/llm/src/adapter-failure.ts'
import { callConfigEquals, isAgentLoopRequest, markAgentLoopRequest } from './rc/packages/llm/llm/src/call-config.ts'
import { HarnessError } from './rc/packages/llm/llm/src/error.ts'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function errMsg(fn: () => unknown): string {
  try {
    fn()
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
  assert.fail('expected call to throw')
}

function case1(): void {
  const c = 'case_1_v01_brand_api_key_and_attribution'

  const brands = {
    messageId: MessageId('msg-1'),
    toolCallId: ToolCallId('tc-1'),
    providerRequestId: ProviderRequestId('req-1'),
    llmAttemptId: LlmAttemptId('att-1'),
    reasoningEffortId: ReasoningEffortId('high'),
  }
  const keyChecks = [
    normalizeApiKey('sk-0123456789abcdef'),
    normalizeApiKey('  sk-abc\t\n'),
    normalizeApiKey(''),
    normalizeApiKey('   '),
    normalizeApiKey('\t'),
    normalizeApiKey('!~'),
    normalizeApiKey('sk-\u{1F600}abc'),
    normalizeApiKey('sk-你好'),
    normalizeApiKey('sk-abc，'),
    normalizeApiKey('sk-abc def'),
    normalizeApiKey('sk-abc\x01'),
    normalizeApiKey('sk-café'),
  ]
  trace(c, 1, 'brand_and_api_key', { brands, keyChecks })

  const prev = process.env.DSH_USER_AGENT_SUFFIX
  try {
    delete process.env.DSH_USER_AGENT_SUFFIX
    const staticId = {
      product: APP_IDENTITY.product,
      version: APP_IDENTITY.version,
      url: APP_IDENTITY.url,
      suffixIsUndefined: APP_IDENTITY.suffix === undefined,
    }
    const defaultUa = userAgent()
    const defaultHeaders = attributionHeaders()

    const forkIdentity: AppIdentity = {
      product: 'fork-agent',
      version: '9.9.9',
      url: 'https://example.com/fork-agent',
    }
    const customUa = userAgent(forkIdentity)
    const customWithSuffixUa = userAgent({ ...forkIdentity, suffix: 'dsh-profile/web' })
    const customHeaders = attributionHeaders(forkIdentity)

    process.env.DSH_USER_AGENT_SUFFIX = 'dsh-profile/web'
    const envSuffixUa = userAgent()

    process.env.DSH_USER_AGENT_SUFFIX = ''
    const emptyEnvSuffixUa = userAgent()

    const badSuffixErrors: string[] = []
    for (const bad of ['dsh-profile/my web', 'dsh-profile/web\r\nx-injected: 1', 'dsh-profile/(web)', 'dsh-profile/a/b']) {
      process.env.DSH_USER_AGENT_SUFFIX = bad
      badSuffixErrors.push(errMsg(() => userAgent()))
    }

    trace(c, 2, 'attribution', {
      staticId,
      defaultUa,
      defaultHeaders,
      customUa,
      customWithSuffixUa,
      customHeaders,
      envSuffixUa,
      emptyEnvSuffixUa,
      badSuffixErrors,
    })
  } finally {
    if (prev === undefined) delete process.env.DSH_USER_AGENT_SUFFIX
    else process.env.DSH_USER_AGENT_SUFFIX = prev
  }

  casePass(c)
}

function case2(): void {
  const c = 'case_2_v02_call_config_and_agent_loop_identity'

  const base = { provider: 'p', model: 'm' }
  const eqResults = [
    callConfigEquals(base, base),
    callConfigEquals(base, { provider: 'x', model: 'm' }),
    callConfigEquals(base, { provider: 'p', model: 'x' }),
    callConfigEquals({ ...base, reasoningEffort: ReasoningEffortId('high') }, base),
    callConfigEquals(
      { ...base, reasoningEffort: ReasoningEffortId('high') },
      { ...base, reasoningEffort: ReasoningEffortId('high') },
    ),
    callConfigEquals({ ...base, temperature: 0.5 }, base),
    callConfigEquals({ ...base, maxTokens: 1 }, { ...base, maxTokens: 2 }),
    callConfigEquals({ ...base, stop: ['a'] }, base),
    callConfigEquals({ ...base, stop: ['a'] }, { ...base, stop: ['a', 'b'] }),
    callConfigEquals({ ...base, stop: ['a'] }, { ...base, stop: ['b'] }),
    callConfigEquals({ ...base, stop: ['a', 'b'] }, { ...base, stop: ['a', 'b'] }),
  ]
  trace(c, 1, 'call_config_equals', { eqResults })

  const req = Object.freeze({ provider: 'mock', model: 'model', messages: [] })
  const copy = { ...req }
  const before = isAgentLoopRequest(req)
  const returnedSame = markAgentLoopRequest(req) === req
  const after = isAgentLoopRequest(req)
  const copyMarked = isAgentLoopRequest(copy)
  const ownKeysCount = Object.keys(req).length
  trace(c, 2, 'agent_loop_identity', { before, returnedSame, after, copyMarked, ownKeysCount })

  casePass(c)
}

function case3(): void {
  const c = 'case_3_v03_error_codes_patterns_chain_and_adapter_failure'

  const codeCount = Object.keys(LLM_FAILURE_CODES).length
  const choices = [...RETRY_CODE_CHOICES]
  const constants = [
    CONTEXT_WINDOW_EXCEEDED_CODE,
    QUOTA_EXCEEDED_CODE,
    ACCOUNT_QUOTA_EXCEEDED_CODE,
    EMPTY_RESPONSE_CODE,
    INVALID_CREDENTIAL_CODE,
    IMAGE_OFFLOAD_REQUIRED_CODE,
  ]

  const ctxSamples = [
    'context_length_exceeded',
    'Context window overflow!',
    'CONTEXT-LENGTH-LIMIT_EXCEEDED',
    'maximum allowed context length',
    'max context window',
    'Your prompt is too large for this model context window',
    'input too long for the model',
    'request exceeds the model\'s context length',
    'unrelated network timeout',
  ].map(s => isContextWindowExceededError(s))

  const quotaSamples = [
    'insufficient_quota',
    'Insufficient balance',
    'quota exhausted',
    'usage_limit_reached',
    'exceeded your current quota',
    'credits depleted',
    'out of budget',
    'rate limit exceeded',
  ].map(s => isQuotaExceededError(s))

  const leaf = new Error('root cause')
  const mid = new Error('wrapper', { cause: leaf })
  const dup = new HarnessError('root cause', 'SERVER', { cause: leaf })
  const agg = new AggregateError([leaf, new Error('second')], 'multi')
  const cyclic = new Error('loop') as Error & { cause?: unknown }
  cyclic.cause = cyclic
  const diamondA = new Error('A', { cause: leaf })
  const diamondB = new Error('B', { cause: leaf })
  const diamond = new AggregateError([diamondA, diamondB], 'diamond')
  const plainMsg = { message: 'plain data message' }
  const hostile = { [Symbol.toPrimitive]() { throw new Error('boom') } }

  const chains = [
    errorChain(mid),
    errorChain(dup),
    errorChain(agg),
    errorChain(cyclic),
    errorChain(diamond),
    errorChain(plainMsg),
    errorChain(hostile),
    errorChain('raw string'),
    errorChain(42),
  ]
  const harnessFlags = [
    isHarnessError(dup),
    isHarnessError(mid),
    isHarnessError(plainMsg),
  ]
  trace(c, 1, 'error_codes_patterns_and_chain', {
    codeCount,
    choices,
    constants,
    ctxSamples,
    quotaSamples,
    chains,
    harnessFlags,
  })

  let getterInvoked = false
  const accessorErr = new Error('provider failed')
  Object.defineProperty(accessorErr, 'failure', { get() { getterInvoked = true; return { message: 'bad', code: 'BAD' } } })
  Object.defineProperty(accessorErr, 'code', { get() { getterInvoked = true; return 'BAD' } })

  const validCarried = Object.assign(new Error('provider failed'), {
    code: 'RATE_LIMIT',
    failure: {
      message: 'slow down',
      code: 'RATE_LIMIT',
      status: 429,
      providerRetryAfterMs: 1500,
      requestId: 'req-429',
      offloadImages: 2,
    },
  })

  const mismatchCode = Object.assign(new Error('provider failed'), {
    code: 'OTHER',
    failure: { message: 'slow down', code: 'RATE_LIMIT' },
  })

  const malformed = Object.assign(new Error('provider failed'), {
    code: 'FOREIGN',
    failure: { message: 'provider failed', code: 'FOREIGN', requestId: '' },
  })

  const badStatus = Object.assign(new Error('provider failed'), {
    code: 'SERVER',
    failure: { message: 'provider failed', code: 'SERVER', status: 99 },
  })

  const badMsgGetter = new Error('provider failed')
  Object.defineProperty(badMsgGetter, 'message', { get() { throw new Error('message getter failed') } })

  const normalized = [
    normalizeLlmFailure(hostile),
    normalizeLlmFailure(''),
    normalizeLlmFailure(null),
    normalizeLlmFailure(accessorErr),
    normalizeLlmFailure(validCarried),
    normalizeLlmFailure(mismatchCode),
    normalizeLlmFailure(malformed),
    normalizeLlmFailure(badStatus),
    normalizeLlmFailure(badMsgGetter),
  ]
  trace(c, 2, 'adapter_failure', { getterInvoked, normalized })

  casePass(c)
}

function case4(): void {
  const c = 'case_4_v04_retry_policy_schema_and_resolve'

  const defaults = resolveRetryPolicy(undefined, 'provider.retryPolicy')
  const retryableCodes = ['BUSY']
  const configured = resolveRetryPolicy({
    mode: 'normal',
    maxRetries: 4,
    retryableCodes,
    backoff: { initialDelayMs: 25, maxDelayMs: 100, jitterRatio: 0 },
  }, 'provider.retryPolicy')
  retryableCodes.push('LATE')

  const alwaysDefault = resolveRetryPolicy({ mode: 'always' }, 'provider.retryPolicy')
  const alwaysLayered = resolveRetryPolicy({
    mode: 'always',
    maxRetries: 5,
    retryableCodes: ['SERVER'],
  } as unknown as RetryPolicyConfig, 'provider.retryPolicy')

  const maxSafePolicy = resolveRetryPolicy({
    mode: 'normal',
    maxRetries: Number.MAX_SAFE_INTEGER,
  }, 'provider.retryPolicy')

  const invalidConfigs: unknown[] = [
    { mode: 'normal', maxRetries: -1 },
    { mode: 'normal', maxRetries: 1.5 },
    { mode: 'normal', maxRetries: Number.MAX_SAFE_INTEGER + 1 },
    { mode: 'always', backoff: { initialDelayMs: 0 } },
    { mode: 'normal', backoff: { maxDelayMs: Number.POSITIVE_INFINITY } },
    { mode: 'normal', backoff: { initialDelayMs: MAX_TIMER_DELAY_MS + 1 } },
    { mode: 'always', backoff: { maxDelayMs: MAX_TIMER_DELAY_MS + 1 } },
    { mode: 'normal', backoff: { initialDelayMs: 20, maxDelayMs: 10 } },
    { mode: 'always', backoff: { jitterRatio: 1.1 } },
    { mode: 'normal', retryableCodes: [] },
    { mode: 'normal', retryableCodes: ['SERVER', 'SERVER'] },
    { mode: 'normal', retryableCodes: [''] },
    { mode: 'normal', retryableCodes: [429] },
    { mode: 'normal', maxRetires: 1 },
    { mode: 'always', backoff: { initialDelay: 1 } },
    { mode: 'sometimes' },
  ]
  const invalidErrors = invalidConfigs.map(cfg => errMsg(() => resolveRetryPolicy(cfg as RetryPolicyConfig, 'provider.retryPolicy')))

  trace(c, 1, 'resolve_retry_policy', {
    defaults,
    defaultsFrozen: Object.isFrozen(defaults),
    configured,
    alwaysDefault,
    alwaysLayered,
    maxSafeRetries: maxSafePolicy.mode === 'normal' ? maxSafePolicy.maxRetries : -1,
    invalidErrors,
  })

  const schemaRejects = [
    errMsg(() => RetryPolicySchema({ mode: 'always', backoff: { initialDelayMs: 0 } })).length > 0,
    errMsg(() => RetryPolicySchema({ mode: 'normal', retryableCodes: [] })).length > 0,
    errMsg(() => RetryPolicySchema({ mode: 'normal', retryableCodes: [''] })).length > 0,
  ]
  const minVal = RetryPolicySchema({ mode: 'normal', retryableCodes: ['X'], backoff: { initialDelayMs: Number.MIN_VALUE } })
  const restored = new Schema(JSON.parse(JSON.stringify(RetryPolicySchema.toJSON())) as Schema<RetryPolicyConfig>)
  const normalBranch = restored.list?.find(branch => branch.dict?.['mode']?.value === 'normal')
  const item = normalBranch?.dict?.['retryableCodes']?.inner
  const jsonChoices = item?.list?.flatMap((branch): unknown[] => branch.type === 'const' ? [branch.value] : []) ?? []
  const customAdmitted = restored({ mode: 'normal', retryableCodes: ['SERVER', 'Overloaded_529'] })
  const restoredRejectsEmpty = errMsg(() => restored({ mode: 'normal', retryableCodes: [''] })).length > 0

  trace(c, 2, 'retry_policy_schema', {
    schemaRejects,
    minValRetryableCodes: minVal.mode === 'normal' ? minVal.retryableCodes : [],
    minValInitialDelayPos: (minVal.backoff?.initialDelayMs ?? 0) > 0,
    jsonChoices,
    customAdmittedCodes: customAdmitted.mode === 'normal' ? customAdmitted.retryableCodes : [],
    restoredRejectsEmpty,
  })

  casePass(c)
}

case1()
case2()
case3()
case4()
rawStdoutLog('ALL_SPEC_PASS|4')
