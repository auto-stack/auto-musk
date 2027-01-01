# PLAN-269: `@deepseek-ai/dsh-file-reference-local`

- **Status**: Completed (archived)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-file-reference-local` (2/2 closure)
- **Depends On**: `022`, `027`, `056`, `058`, `069`, `090`
- **Sources**:
  - `packages/context/file-reference-local/src/search.ts` (`ad4571cc97b8547c55b12ddd65e79022b9e4e52c`)
  - `packages/context/file-reference-local/src/index.ts` (`a179cebafbad2e3b05741571d84c5475de3d1cdf`)
- **Tests**:
  - `packages/context/file-reference-local/tests/search.spec.ts` (`a12b41a5b60925bbcd6131c3d5a454ab1ccee06b`)
  - `packages/context/file-reference-local/tests/service.spec.ts` (`df94c8ab647498c091b5ebfb396aa41268fa2d56`)

## Scope
- Pure Auto port of `WorkspaceFileSearch`, ranking/scoring/subsequence/dotfile filtering, defaults, and `LocalFileReferenceService` reusing `dsh_file_reference`. Native `node:fs/promises` (`readdir`, `lstat`) abstracted via `set_file_search_host` / `reset_file_search_host`.
