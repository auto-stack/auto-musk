import type { Context } from '@deepseek-ai/cordis'
import type { ToolDefinition, ToolExecutor } from '@deepseek-ai/dsh-tools'
import { NativeToolExecutor, apply, inject, name } from '@deepseek-ai/dsh-tool-executor-native'

const pluginName: string = name
const pluginInject: readonly string[] = inject
void pluginName
void pluginInject

function check(ctx: Context, tool: ToolDefinition): void {
  const exec: ToolExecutor = new NativeToolExecutor(ctx)
  const execWithMax = new NativeToolExecutor(ctx, () => 4)
  const desc = exec.describe([tool])
  void desc.schemas
  void execWithMax
  apply(ctx)
}

void check

// @ts-expect-error NativeToolExecutor expects Context as first arg
new NativeToolExecutor('bad')
// @ts-expect-error maxParallel callback must return number
new NativeToolExecutor({} as Context, () => 'four')
// @ts-expect-error describe expects readonly ToolDefinition[]
new NativeToolExecutor({} as Context).describe('not-an-array')
