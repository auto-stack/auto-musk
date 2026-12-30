import type { Context } from '@deepseek-ai/cordis'
import * as skillOffice from '@deepseek-ai/dsh-skill-office'
import type { Config, PythonEnvironment, ResolvedConfig } from '@deepseek-ai/dsh-skill-office'

export const _name: string = skillOffice.name
export const _inject: readonly string[] = skillOffice.inject
export const _apply = skillOffice.apply
export type _Check = [Config, PythonEnvironment, ResolvedConfig, Context]
