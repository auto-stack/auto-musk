import * as Compact from './rc/packages/compaction/command-compact/src/index.ts'

export function checkSignatures(): void {
  void [Compact.name, Compact.inject, Compact.apply]
}
