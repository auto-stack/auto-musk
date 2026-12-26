import ComputerUseRegistryDefault, { ComputerUseRegistry } from './rc/packages/computer-use/computer-use/src/index.ts'
import { ComputerUseProviderName } from './rc/packages/computer-use/computer-use/src/brand.ts'
import type { ComputerUseProviderName as ComputerUseProviderNameType } from './rc/packages/computer-use/computer-use/src/brand.ts'

export function checkSignatures(name: ComputerUseProviderNameType): void {
  const branded = ComputerUseProviderName('cua-driver-mcp')
  void [ComputerUseRegistryDefault, ComputerUseRegistry, branded, name]
}
