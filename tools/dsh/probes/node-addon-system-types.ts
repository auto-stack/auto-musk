// Type-check probe for PLAN-198 (`@deepseek-ai/node-addon-system`).
import {
  LAUNCHER_BIN,
  LAUNCHER_FAILURE_EXIT,
  grantArgs,
  launcherPath,
  probe,
} from './rc/native/system/packages/entry/src/index.ts'
import type {
  LandlockEnforcement,
  LauncherGrants,
} from './rc/native/system/packages/entry/src/index.ts'
import { tryLockExclusive } from './rc/native/system/packages/entry/src/flock.ts'

export type _Bin = typeof LAUNCHER_BIN
export type _Exit = typeof LAUNCHER_FAILURE_EXIT
export type _Enf = LandlockEnforcement
export type _Grants = LauncherGrants
export type _Fns = [typeof launcherPath, typeof grantArgs, typeof probe, typeof tryLockExclusive]
