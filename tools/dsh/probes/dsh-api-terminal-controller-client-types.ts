// Note: `client/model.ts` imports the generated `@deepseek-ai/dsh-api-terminal-controller/remote`
// declaration (`lib/typert.remote-client.d.ts`), which is absent in raw RC source trees, and
// `client/{retention,roster,index}.ts` import `model.ts` transitively.
// Mirror PLAN-211/213/215 by checking the non-generated client modules, gateway client type, and shared wire types directly.
import type { ClientRemote } from './rc/packages/api/gateway/src/client/index.ts'
import { TerminalBindings } from './rc/packages/api/terminal-controller/src/client/bindings.ts'
import {
  TerminalCloseRequests,
  type TerminalCloseRequest,
} from './rc/packages/api/terminal-controller/src/client/close-requests.ts'
import { TerminalInventory } from './rc/packages/api/terminal-controller/src/client/inventory.ts'
import {
  preferredShell,
  rememberShell,
} from './rc/packages/api/terminal-controller/src/client/shell-preference.ts'
import type {
  TerminalEnvironment,
  TerminalFrame,
  TerminalInput,
  TerminalRetentionFrame,
  TerminalShell,
  WebTerminalId,
  WebTerminalInfo,
} from './rc/packages/api/terminal-controller/src/types.ts'

export type CheckTerminalClient = {
  remote: ClientRemote
  bindingsCtor: typeof TerminalBindings
  closeReqsCtor: typeof TerminalCloseRequests
  closeReq: TerminalCloseRequest
  inventoryCtor: typeof TerminalInventory
  prefFn: typeof preferredShell
  remFn: typeof rememberShell
  id: WebTerminalId
  info: WebTerminalInfo
  shell: TerminalShell
  env: TerminalEnvironment
  input: TerminalInput
  frame: TerminalFrame
  retFrame: TerminalRetentionFrame
}
