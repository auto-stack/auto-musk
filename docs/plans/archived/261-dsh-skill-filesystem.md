# PLAN-261: `@deepseek-ai/dsh-skill-filesystem`

- **Status**: Completed (archived)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-skill-filesystem` (1/1 closure, `bundle/base` dependency)
- **Depends On**: `022`, `027`, `035`, `066`, `081`
- **Source**: `packages/skill/skill-filesystem/src/index.ts` (`ea39cefb3d9f8e7b65150d64583360572fa6b346`)
- **Specs**:
  - `packages/skill/skill-filesystem/tests/skill-filesystem.spec.ts` (`a4edaedc181781fb3f8d3485d4a1b4e65cd59047`)
  - `packages/skill/skill-filesystem/tests/skill-filesystem-watcher.spec.ts` (`34de350b11eb11f5ffba7018d41106728aade1d7`)

## Scope
- Pure Auto port of `name`, `inject`, `Config`, `apply`, `FileSystemSkillProvider` (`list`, `get`, `observeHostMutation`, `dispose`), root precedence ranks, frontmatter YAML parsing & legacy invocation key rejection, `SkillWatchManager` LRU eviction, watch event relevance checks, and `set_skill_fs_host` seam for `node:fs`/`chokidar`.
