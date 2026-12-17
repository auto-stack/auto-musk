import { Context } from '@deepseek-ai/cordis'
import {
  exitOnStdinEnd,
  internals,
  parseCmdline,
  provideCmdline,
  type AppExit,
  type AppReady,
  type AppStdin,
  type CmdlineArgs,
  type CmdlineHost,
} from '@deepseek-ai/dsh-cmdline'

type CommanderCommand = Parameters<typeof parseCmdline>[1]

const ctx = new Context()
const ready: AppReady = {
  onReady(listener) {
    listener()
    return () => {}
  },
}
const exitFn: AppExit = (_code: number) => {}
const host: CmdlineHost = {
  args: ['--port', '8080'],
  exit: exitFn,
  ready,
}

provideCmdline(ctx, host)
const argsSvc: CmdlineArgs | undefined = ctx.cmdlineArgs
const readArgs: readonly string[] = argsSvc ? argsSvc.get() : []
const stdin: AppStdin = internals.stdin
const ended: boolean = stdin.readableEnded

declare const cmd: CommanderCommand
if (cmd !== undefined) {
  parseCmdline(ctx, cmd)
}
exitOnStdinEnd(ctx, 'type.probe')

const _used = [readArgs, ended, ctx.appExit, ctx.appReady]
void _used

export type { CmdlineArgs, AppExit, AppReady, CmdlineHost, AppStdin }
