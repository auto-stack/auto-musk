# PLAN-267: `@deepseek-ai/dsh-command-goal`

- **Status**: Completed (archived)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-command-goal` (1/1 closure)
- **Depends On**: `027`, `048`, `074`, `176`
- **Source**: `packages/goal/command-goal/src/index.ts` (`9238d76632799d1e9c0384ea9f21593a9dcd0c24`)
- **Test**: `packages/goal/command-goal/tests/command-goal.spec.ts` (`6cb4cf83c99eeb48a9fa9fe78f2b4464dfcd0816`)

## Scope
- Pure Auto port of `/goal` command plugin (`PLUGIN_NAME`, `inject_services`, `parse_goal_command`, `render_goal`, `execute_goal_command`, `apply`) reusing `dsh_commands.brand.command_definition_id`, `dsh_llm.message.create_user_message`, and `dsh_goal.runtime.js_goal_error_proto`.
