# PLAN-079 交付报告 · `@deepseek-ai/dsh-tool-todo`

- **状态**：已完成并经独立复审一次通过（R1 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 4`）
- **包名**：`@deepseek-ai/dsh-tool-todo`（整包闭合 `3/3`；`scc_deferred_sources = []`；解锁 40 个下游包；零 `node:*` 导入）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/079-dsh-tool-todo.md) · [复审](../reviews/079-dsh-tool-todo.md) · [index](../../upstream/maps/packages/todo/tool-todo/src/index.toml) / [types](../../upstream/maps/packages/todo/tool-todo/src/types.toml) / [client](../../upstream/maps/packages/todo/tool-todo/src/client.toml)

## 交付内容

- `packages/todo/tool-todo/pac.at`：纯 Auto 包定义（`cosmokit`, `schemastery`, `cordis`, `dsh_session`, `dsh_session_projection`, `dsh_tools`）。
- `packages/todo/tool-todo/src/types.at` & `src/client.at`：`TodoItem` 领域类型与纯类型客户端桶重导出。
- `packages/todo/tool-todo/src/index.at`：`PLUGIN_NAME` (`"tool-todo"`)、`tool_todo_inject()`、`tool_todo_config_schema()`、`todos_projection_schema()`、`apply(ctx, config)`（注册 `todos` v2 站立投影与 `todo_write` 工具）以及 `tool_todo_plugin()` 命名空间插件对象。
- `packages/todo/tool-todo/tests/tool_todo.spec.at`、`tools/dsh/probes/tool-todo{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`（`[leaves."079"]` + 2 `scc_peer_sources`）、3 份映射 TOML（`index.toml` 强制 `dsh_tools.index`、`client.toml` 无 `[[symbols]]`）、`tools/dsh/verify.py`（`PLAN_SPECS["079"]`, 4 份上游规格 `33/33` 全绿）、`tests/test_dsh_079_tool_todo.py`（2 负控 + 5 语义变异）。

## 验证结果（基线 `30e9a77`）

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 079` | PASS（`manifests=397`, `vendor=9`, `symbols=5`, `scc_deferred_sources=[]`） |
| `verify.py compare 079` | PASS（`vitest=33/33`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `binary_sha256=f558571ff15e852454684a0394fa66e30a820a867f45c310805b497ccc8d64b5`） |
| `ts-resolved-imports.json` | 覆盖 `packages/todo/tool-todo/src/index.ts` |
| `tests/test_dsh_079_tool_todo.py` | `3/3 OK`（`1795.390s`；2 负控 + 5 语义变异全击杀） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（`218.412s`） |
| 跨计划回归（`078`/`058`/`053`） | 全部 PASS（`48/48`, `208/208`, `81/81`；均 `traces=8`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` `prop_own_value`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking: 0`, `non_blocking: 4`） |

## 排障记录

1. 上游 4 份 Vitest 规格实测 `33/33`（`tool-todo` 22 + `projection` 5 + `integration` 2 + `loader-composition` 4，`0` pending），回填锁定并清理误替换后 `verify.py` 仅净增 `66` 行且 LF-only。
2. `ToolRuntime` 依赖 `SystemPrompt`，双端探针补挂 `SystemPrompt`（Auto 为 2 参 `SystemPrompt.create(ctx, JsVal.of_object())`）。
3. `case_1` step 2 改用 `validateJsonSchemaValue` / `validate_json_schema_value` 直接校验已编译的 `def.parameters` JSON Schema（避免额外引入工具执行器包）。
4. `case_4` `ctx.sessionProjections.summaryKeys()` 返回 `Set`，双端统一改为 `.has('todos')`；`tool_todo.spec.at` 新增 `call_err_msg` 与 `promise_value` 解包 `define_tool` 封装的异步 Promise。

## 后续遗留（非阻塞）

见[复审报告](../reviews/079-dsh-tool-todo.md) `[N1]`–`[N4]`。
