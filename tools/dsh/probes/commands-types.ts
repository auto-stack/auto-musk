import type {
  CommandDescriptor,
  CommandExecution,
  CommandInputDescriptor,
  CommandResult,
  CommandSource,
  CommandSubmitAttachment,
} from '@deepseek-ai/dsh-commands'
import type { CommandDefinitionId, CommandId } from '@deepseek-ai/dsh-commands/brand'
import type { BuiltinCommandName } from '@deepseek-ai/dsh-commands/builtin'
import {
  CommandRuntime,
  parseCommand,
} from '@deepseek-ai/dsh-commands'
import { builtinCommandName, builtinCommandTokens, resolveCommand } from '@deepseek-ai/dsh-commands/builtin'

const _brandCheck = (a: CommandDefinitionId, b: CommandId, c: BuiltinCommandName) => ({ a, b, c })
const _typeCheck = (
  d: CommandDescriptor,
  e: CommandExecution,
  i: CommandInputDescriptor,
  r: CommandResult,
  s: CommandSource,
  a: CommandSubmitAttachment,
) => ({ d, e, i, r, s, a })

export const _checkCommandsTypes = {
  _brandCheck,
  _typeCheck,
  CommandRuntime,
  parseCommand,
  builtinCommandName,
  builtinCommandTokens,
  resolveCommand,
}
