import * as Present from './rc/packages/deliverables/tool-present/src/index.ts'
import type { Config } from './rc/packages/deliverables/tool-present/src/index.ts'
import type { PresentedFile } from './rc/packages/deliverables/tool-present/src/types.ts'

export function checkSignatures(cfg: Config, file: PresentedFile): void {
  const parsed = Present.Config(cfg)
  void [Present.name, Present.inject, Present.apply, parsed, file]
}
