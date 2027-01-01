# PLAN-266: `@deepseek-ai/dsh-goal-round-driver`

- **Status**: Completed (archived)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-goal-round-driver` (2/2 closure)
- **Depends On**: `027`, `048`, `052`, `056`, `176`
- **Sources**:
  - `packages/goal/goal-round-driver/src/prompt.ts` (`d98f0bb83a90710da0a8c45fbb80facc76f5652f`)
  - `packages/goal/goal-round-driver/src/index.ts` (`d3ddfda4cc4d547ccebdf0a38de8ed34c3b5dfc0`)
- **Test**: `packages/goal/goal-round-driver/tests/goal-round-driver.spec.ts` (`d9f97df07db3f2823c0824b369f811f3803d8b37`)

## Scope
- Pure Auto port of `renderGoalRoundPrompt` and `goal-round-driver` plugin (`name`, `inject`, `apply`) reusing `dsh_llm.message.create_user_message`, `cosmokit.index.deep_equal`, `cosmokit.misc.js_strict_equal`, and `schemastery.index.js_json_stringify`.
