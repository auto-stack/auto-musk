import type { Context } from '@deepseek-ai/cordis'
import {
  bindTypertRemote,
  createTypertRemoteInfo,
  isRemoteJsonValue,
  isRemoteUplinkItem,
  isTypertOwnedValue,
  isTypertRemoteMethod,
  isTypertRemoteSegment,
  principalOf,
  Remote,
  RemoteError,
  remoteErrorOf,
  remoteMethods,
  RemoteScope,
  TYPERT_OWNED_VALUE,
  typertOwnedValue,
  TypertRemoteService,
  type InvocationDescriptor,
  type PeerId,
  type Principal,
  type RemoteAccessResource,
  type RemoteAccessResourceKind,
  type RemoteErrorCode,
  type RemoteFailure,
  type RemoteInvocation,
  type RemoteResult,
  type RemoteStream,
  type TypertGatewayBinding,
  type TypertOwnedValue,
  type TypertRemoteInfo,
  type TypertRemoteSpec,
} from '@deepseek-ai/dsh-typert-protocol'

const err: RemoteError<'gateway/bad-request'> = new RemoteError('gateway/bad-request', 'missing', { issues: [] })
const fail: RemoteFailure | undefined = remoteErrorOf(err)
const owned: TypertOwnedValue<number> = typertOwnedValue(1, () => {})
const sym: typeof TYPERT_OWNED_VALUE = TYPERT_OWNED_VALUE
const okOwned: boolean = isTypertOwnedValue(owned)
const jsonOk: boolean = isRemoteJsonValue({ a: 1 })
const uplinkOk: boolean = isRemoteUplinkItem(undefined)
const segOk: boolean = isTypertRemoteSegment('goals.list')
const prin: Principal | undefined = principalOf(undefined)
const resKind: RemoteAccessResourceKind = 'global'
const resObj: RemoteAccessResource = { kind: 'global' }

declare class SampleService extends TypertRemoteService {
  ping(): Promise<string>
}

function checkService(svc: SampleService, ctx: Context, spec: TypertRemoteSpec, zod: never): void {
  const b: TypertGatewayBinding<SampleService> = bindTypertRemote(svc, 'sample')
  const ms = remoteMethods(svc)
  const info: TypertRemoteInfo = createTypertRemoteInfo(spec, zod)
  const d0: InvocationDescriptor | undefined = info.descriptors[0]
  const isM: boolean = d0 ? isTypertRemoteMethod(d0) : false
  void [b, ms, isM, ctx]
}

type _Peer = PeerId
type _Code = RemoteErrorCode
type _Inv = RemoteInvocation
type _Res = RemoteResult<string>
type _Stream = RemoteStream<string, number>

// Negative type checks
// @ts-expect-error PeerId is branded and cannot take a raw string
const _badPeer: PeerId = 'raw-peer-id'
// @ts-expect-error RemoteError requires at least 3 arguments
const _badErr = new RemoteError('gateway/bad-request', 'missing')
// @ts-expect-error RemoteScope rejects unknown option keys
const _badScope = RemoteScope('x' as never, { bogus: true })
// @ts-expect-error typertOwnedValue release callback must return void/not number-only invalid signature check: non-callable release
const _badOwned = typertOwnedValue(1, 'not-a-fn')

void [err, fail, owned, sym, okOwned, jsonOk, uplinkOk, segOk, prin, resKind, resObj, Remote, checkService, _badPeer, _badErr, _badScope, _badOwned]
