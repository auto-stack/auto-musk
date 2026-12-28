import type {
  Config,
  InvokeRemoteRequest,
  PendingRemoteEventInfo,
  RemoteEventHostInfo,
  TypertGateway,
  TypertGatewayErrorCode,
  TypertGatewayFaultDetails,
  TypertGatewayWireStream,
  TypertRemoteEventContext,
  TypertRemoteEventDispatch,
  TypertRemoteEventFrame,
  TypertRemoteEventInvocation,
  TypertRemoteEventOutcome,
  TypertRemoteEventSource,
} from './rc/packages/api/gateway/src/index.ts'
import DefaultGateway, {
  TypertGatewayError,
  TypertGatewayService,
} from './rc/packages/api/gateway/src/index.ts'

export type _Check = {
  cfg: Config
  req: InvokeRemoteRequest
  info: PendingRemoteEventInfo
  host: RemoteEventHostInfo
  gw: TypertGateway
  code: TypertGatewayErrorCode
  details: TypertGatewayFaultDetails
  wire: TypertGatewayWireStream
  evCtx: TypertRemoteEventContext
  evDisp: TypertRemoteEventDispatch
  evFrame: TypertRemoteEventFrame
  evInv: TypertRemoteEventInvocation
  evOut: TypertRemoteEventOutcome
  evSrc: TypertRemoteEventSource
  err: TypertGatewayError
  svc: TypertGatewayService
  def: typeof DefaultGateway
}

const _same: typeof DefaultGateway = TypertGatewayService
void _same
