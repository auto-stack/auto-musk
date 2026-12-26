import {
  Config,
  ShellEnvError,
  ShellEnvRegistry,
  apply,
  inject,
  name,
} from './rc/packages/shell/shell-env/src/index.ts'
import type {
  BashEnvContributor,
  BashEnvVariable,
  BashEnvVariableInfo,
  ShellEnvErrorCode,
} from './rc/packages/shell/shell-env/src/index.ts'

export function checkSignatures(
  contributor: BashEnvContributor,
  variable: BashEnvVariable,
  info: BashEnvVariableInfo,
  code: ShellEnvErrorCode,
): void {
  const cfg = Config({})
  void [ShellEnvError, ShellEnvRegistry, apply, inject, name, cfg, contributor, variable, info, code]
}
