# PLAN-087 独立复审报告：`@deepseek-ai/dsh-mcp-resources`

- 审查轮次：R1
- 结论：**`VERDICT: PASS`**
- `blocking_findings`: `0`
- `non_blocking_findings`: `4`
- 审查对象：`plan-087-dev` @ `a7f2b00ce11efb2037968bfe5ec0d6c75938cb92`（基线 `main` @ `00f7cdd`）
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 审查代理：`self`（只读独立审查，会话 `9d681c04-91ec-4d0a-9437-28992a44c13a`）

## 1. 纯 Auto 与工程卫生（PASS）

- `git diff --name-only main...a7f2b00`：严格 14 个 `PLAN-087` 文件。
- 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 `__pycache__`、全部 14 文件 LF-only（`crlf=0`）、`wt-guard.ps1` 输出 `clean`。
- 跨包 `use` 仅经 `<pkg>.index.*` barrel；`JsCallable`（`MrCb`, `MtCb`, `TMockCb`）均严格 2 字段；`TAG_*` 常量与 `vendor/cosmokit/src/misc.at:5-20` 完全一致。
- `pac.at` 仅声明 `cosmokit`、`schemastery`、`cordis`、`dsh_scope`、`dsh_tools`（`dsh-llm`、`dsh-util-values`、`dsh-system-prompt` 为上游纯类型引用）。

## 2. 上游语义对齐（PASS）

- `upstream/dsh.lock` 全部 5 个 blob 哈希与上游 `9c2670d3bce5275e0d1610272958121af87787bb` 完全一致。
- `render.at`：`render_resource_result` 使用 `str_to_utf16` 替换字符串 `blob` 字段为描述符，保留规范 JSON 处理与服务归因前缀。
- `tools.at`：`register_resource_tools` 注册 `list_mcp_resources`、`list_mcp_resource_templates`、`read_mcp_resource`（均 `isConcurrencySafe: () => true`、`output.schema = { type: "json" }`、`cursor` 为 `undefined` 时省略），并返回含 `sym_iterator()` 的可迭代对象交 `ctx.effect`。
- `index.at`：`McpResourceRuntime` 继承 `Service("mcpResources")`（`static inject = ["tools"]`），使用 `create_scoped_layers`/`create_named_entries`/`create_scope_js`/`scope_of`，重复与不可用报错逐字符对齐上游，排空 `merged.keys()` 迭代器按 UTF-16 排序输出 `mcp-resource-servers` 段落，保留 LIFO 卸载与失败回滚。

## 3. 非阻塞发现（4 项）

1. `packages/mcp/mcp-resources/src/index.at:32,81-87`：`mr_fn_call_3` 与 `TAG_OBJECT` 未使用。
2. `packages/mcp/mcp-resources/src/render.at:12-22`：`TAG_BOOL`、`TAG_INT`、`TAG_FLOAT` 未使用；顶层非 `JsonValue` 的 `undefined`/`func`/`symbol` 返回 `""` 而非 `"undefined"`。
3. `packages/mcp/mcp-resources/src/index.at:338-344`：`dup_err` 构造不含 `stack` 的普通 `{ name: "Error", message }` 对象。
4. `packages/mcp/mcp-resources/src/index.at:463-468`：`McpResourceRuntime.create` 以 `if inject_fn.tag() != TAG_UNDEFINED` 保护 `ctx.inject(["systemPrompt"], ...)`。

## 4. 独立复验回执

- `check-source 087`：`PASS`（`manifests=397, vendor=9, symbols=3, scc_deferred_sources=[]`）
- `compare 087`：`PASS`（`vitest=18/18, pending=0, type_probe=0, auto_cases=4 == ts_cases, traces=8, first_diff=null, proof.engine="a2r", legacy_dispatches=0, binary_sha256=6378cbc3aa66764a2026aed86d82b5e856d99839aa9c4d8af8f7f26a06c431c0`）
- `ts-resolved-imports.json`：含全部 3 份运行时 `.ts`（`index.ts`, `render.ts`, `tools.ts`）。
