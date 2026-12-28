// Type-check probe for PLAN-201 (`@deepseek-ai/dsh-api-gateway` slice 1/3 types).
import type {
  InvokeRemoteRequest,
  PendingRemoteEventInfo,
  TypertGateway,
  TypertGatewayErrorCode,
  TypertGatewayWireStream,
  TypertRemoteEventContext,
  TypertRemoteEventDispatch,
  TypertRemoteEventFrame,
  TypertRemoteEventInvocation,
  TypertRemoteEventOutcome,
  TypertRemoteEventSource,
} from './rc/packages/api/gateway/src/types.ts'
import type { TypertGatewayFaultDetails } from './rc/packages/api/gateway/src/remote-error-codes.ts'
import type {
  RemoteEventAgentId,
  RemoteEventClientId,
  RemoteEventDownlinkFrame,
  RemoteEventId,
  RemoteEventResult,
  RemoteStreamClientMessage,
  RemoteStreamServerMessage,
} from './rc/packages/api/gateway/src/stream-protocol.ts'

export type CheckGatewayCoreTypes = [
  TypertGatewayFaultDetails,
  InvokeRemoteRequest,
  TypertRemoteEventFrame,
  TypertRemoteEventContext,
  TypertRemoteEventOutcome,
  TypertRemoteEventInvocation,
  TypertRemoteEventDispatch,
  TypertRemoteEventSource,
  TypertGatewayWireStream,
  TypertGatewayErrorCode,
  PendingRemoteEventInfo,
  TypertGateway,
  RemoteEventAgentId,
  RemoteEventClientId,
  RemoteEventId,
  RemoteEventDownlinkFrame,
  RemoteEventResult,
  RemoteStreamClientMessage,
  RemoteStreamServerMessage,
]
