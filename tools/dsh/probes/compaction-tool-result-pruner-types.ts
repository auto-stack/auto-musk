import ToolResultPruner, {
  DEFAULTS,
  PRUNE_MARKER,
  codePointLength,
  resolveConfig,
} from './rc/packages/compaction/compaction-tool-result-pruner/src/index.ts'
import type {
  PruneResult,
  PrunedEntry,
  ResolvedConfig,
  ToolResultPruneConfig,
} from './rc/packages/compaction/compaction-tool-result-pruner/src/index.ts'

export function checkSignatures(
  cfg: ToolResultPruneConfig,
  resolved: ResolvedConfig,
  entry: PrunedEntry,
  result: PruneResult,
): void {
  const r = resolveConfig(cfg)
  const n = codePointLength(PRUNE_MARKER)
  void [ToolResultPruner, DEFAULTS, r, n, resolved, entry, result]
}
