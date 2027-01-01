# PLAN-264: `@deepseek-ai/dsh-tool-workspace-dependencies`

- **Status**: Completed (archived)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-workspace-dependencies` (1/1 closure — **closes `packages/skill/*` 100%**)
- **Depends On**: `022`, `027`, `058`
- **Source**: `packages/skill/tool-workspace-dependencies/src/index.ts` (`af22db73cf5ba0fe16999f2cdce0511f402eba6a`)
- **Specs**:
  - `packages/skill/tool-workspace-dependencies/tests/primary-runtime-copy.spec.ts` (`03f2ee0f70ad88f5676a310ee52a764f547e59cd`)
  - `packages/skill/tool-workspace-dependencies/tests/tool-workspace-dependencies.spec.ts` (`0b37c904916e16d7067a56c6583aa3ee03f88eff`)

## Scope
- Pure Auto port of `name`, `inject`, `Config`, `parsePrimaryRuntime`, `readPrimaryRuntime`, `primaryRuntimePythonAliases`, `copyPrimaryRuntime`, `workspaceDependencyPaths`, `resolvePrimaryRuntime`, `installPrimaryRuntime`, and `apply(ctx, config)` (registering `load_workspace_dependencies` via `define_tool`).
- Native `node:fs/promises` (`cp`, `lstat`, `mkdir`, `mkdtemp`, `readFile`, `readlink`, `rename`, `rm`, `stat`, `symlink`) and `process.platform`/`process.arch` abstracted via `set_workspace_deps_host` / `reset_workspace_deps_host`.
- Closes `packages/skill/*` 100%.
