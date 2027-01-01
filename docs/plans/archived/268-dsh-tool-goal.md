# PLAN-268: `@deepseek-ai/dsh-tool-goal`

- **Status**: Completed (archived)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-goal` (3/3 closure — **closes `packages/goal/*` 100%**)
- **Depends On**: `022`, `027`, `048`, `049`, `052`, `056`, `058`, `176`
- **Sources**:
  - `packages/goal/tool-goal/src/authority.ts` (`034c5c3a098e4765c773403f5f7be36a13cbc6c2`)
  - `packages/goal/tool-goal/src/wrapup.ts` (`158f17e886dc94126f44d5fa2a084d51df7776e2`)
  - `packages/goal/tool-goal/src/index.ts` (`c7a4fb1cfe5b7bceaa391fdc2b7a1977e4960818`)
- **Test**: `packages/goal/tool-goal/tests/tool-goal.spec.ts` (`ecc132a478ae6a95cbc88fea86c17b3c646c676d`)

## Scope
- Pure Auto port of `authority`, `wrapup`, and `get_goal`/`create_goal`/`update_goal` tools reusing `dsh_llm`, `dsh_goal`, and `dsh_tools`.
