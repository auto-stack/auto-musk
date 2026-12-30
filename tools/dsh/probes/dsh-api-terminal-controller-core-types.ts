import { lastContentRow, cursorLineStart, renderLines, pageLines } from './rc/packages/api/terminal-controller/src/screen.ts'
import { resolveShell, findShell, discoverShells } from './rc/packages/api/terminal-controller/src/shells.ts'
import { TerminalFollower } from './rc/packages/api/terminal-controller/src/stream.ts'
import { TerminalRetention, type TerminalRetentionPolicy } from './rc/packages/api/terminal-controller/src/retention.ts'
import type {
  WebTerminalId,
  TerminalRetentionFrame,
  TerminalShell,
  TerminalEnvironment,
  TerminalParty,
  TerminalSandboxMode,
  WebTerminalInfo,
  TerminalScreenRequest,
  TerminalScreenPage,
  TerminalScreenMark,
  TerminalCreateRequest,
  TerminalInput,
  TerminalFrame,
} from './rc/packages/api/terminal-controller/src/types.ts'

export type CheckTerminalCore = {
  lastContentRowFn: typeof lastContentRow
  cursorLineStartFn: typeof cursorLineStart
  renderLinesFn: typeof renderLines
  pageLinesFn: typeof pageLines
  resolveShellFn: typeof resolveShell
  findShellFn: typeof findShell
  discoverShellsFn: typeof discoverShells
  followerCtor: typeof TerminalFollower
  retentionCtor: typeof TerminalRetention
  policy: TerminalRetentionPolicy
  id: WebTerminalId
  retFrame: TerminalRetentionFrame
  shell: TerminalShell
  env: TerminalEnvironment
  party: TerminalParty
  sandbox: TerminalSandboxMode
  info: WebTerminalInfo
  screenReq: TerminalScreenRequest
  screenPage: TerminalScreenPage
  screenMark: TerminalScreenMark
  createReq: TerminalCreateRequest
  input: TerminalInput
  frame: TerminalFrame
}
