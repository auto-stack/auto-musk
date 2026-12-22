import type { Config, TodoItem } from '@deepseek-ai/dsh-tool-todo'
import { Config as ConfigSchema, apply, inject, name } from '@deepseek-ai/dsh-tool-todo'

type AssertAssignable<T, U extends T> = U

type _CheckItem = AssertAssignable<{ content: string; status: 'pending' | 'in_progress' | 'completed' }, TodoItem>
type _CheckConfig = AssertAssignable<{ allowParallelInProgress: boolean }, Config>
type _CheckName = typeof name
type _CheckInject = typeof inject
type _CheckApply = typeof apply

void ConfigSchema
void (0 as unknown as _CheckItem)
void (0 as unknown as _CheckConfig)
void (0 as unknown as _CheckName)
void (0 as unknown as _CheckInject)
void (0 as unknown as _CheckApply)
