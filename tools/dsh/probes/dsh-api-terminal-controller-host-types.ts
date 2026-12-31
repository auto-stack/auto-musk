// Note: upstream `src/index.ts(461,13)` triggers a single TS 5.x error when checked directly
// (`const history = confined ? { HISTFILE: ... } : {}; env: { ..., ...history }` fails
// assignability to `Record<string, string>` because the empty branch types `HISTFILE?: undefined`).
// Check `agent.ts`, `terminal.ts`, and `types.ts` directly here (same convention as PLAN-211/213).
import {
  AgentTerminalError,
  AgentTerminalHandle,
  type AgentTerminal,
  type AgentTerminalErrorCode,
  type AgentTerminalRequest,
} from './rc/packages/api/terminal-controller/src/agent.ts'
import { BrowserTerminal } from './rc/packages/api/terminal-controller/src/terminal.ts'
import type {
  TerminalCreateRequest,
  TerminalEnvironment,
  TerminalFrame,
  TerminalInput,
  TerminalRetentionFrame,
  TerminalScreenMark,
  TerminalScreenPage,
  TerminalScreenRequest,
  WebTerminalId,
  WebTerminalInfo,
} from './rc/packages/api/terminal-controller/src/types.ts'

export type CheckTerminalHost = {
  errCtor: typeof AgentTerminalError
  handleCtor: typeof AgentTerminalHandle
  agentTerm: AgentTerminal
  errCode: AgentTerminalErrorCode
  agentReq: AgentTerminalRequest
  browserCtor: typeof BrowserTerminal
  id: WebTerminalId
  info: WebTerminalInfo
  env: TerminalEnvironment
  createReq: TerminalCreateRequest
  input: TerminalInput
  frame: TerminalFrame
  retFrame: TerminalRetentionFrame
  screenReq: TerminalScreenRequest
  screenPage: TerminalScreenPage
  screenMark: TerminalScreenMark
}
