# PLAN-087: `@deepseek-ai/dsh-mcp-resources`（作用域 MCP 资源发现/读取服务与共享工具）

- 状态：实施中
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 整包闭合：`3/3`（`packages/mcp/mcp-resources/src/{render,tools,index}.ts`，`scc_deferred_sources = []`）
- 前置计划：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-043`, `PLAN-058`

## 范围

1. `packages/mcp/mcp-resources/pac.at`：纯 Auto 包 `dsh_mcp_resources`，运行时依赖 `cosmokit`、`schemastery`、`cordis`、`dsh_scope`、`dsh_tools`。
2. `packages/mcp/mcp-resources/src/{render,tools,index}.at`：`render_resource_result`（二进制 `blob` 描述符替换 + 属性归因）、`register_resource_tools`（3 个并发安全只读工具 + `ctx.effect` 部分失败回滚）、`McpResourceRuntime`（`Service('mcpResources')`、作用域叠加层、共享工具生命周期与系统提示 `mcp-resource-servers` 段落）。
3. `packages/mcp/mcp-resources/tests/mcp_resources.spec.at`、`tools/dsh/probes/mcp-resources{,-types}.ts`、`upstream/maps/packages/mcp/mcp-resources/src/{render,tools,index}.toml`、`tests/test_dsh_087_mcp_resources.py`（2 负例 + 5 语义变异）。
4. `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `087`（Vitest `18/18`）。
