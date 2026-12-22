# PLAN-079 独立复审报告 · `@deepseek-ai/dsh-tool-todo`

- **最终复审结论**：`PASS`（R1 首审 `VERDICT: PASS`，`blocking_findings: 0`, `non_blocking_findings: 4`）
- **复审基线**：分支 `plan-079-dev` @ `30e9a778f57c2079ca0c49080a9be52cf7ec65b8`（base `main` @ `b59ef3d`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/todo/tool-todo/pac.at`、`src/{types,client,index}.at`（3/3 源文件）、`tests/tool_todo.spec.at`、`upstream/dsh.lock`、`upstream/maps/packages/todo/tool-todo/src/{types,client,index}.toml`、`tools/dsh/probes/tool-todo{,-types}.ts`、`tools/dsh/verify.py`（`PLAN_SPECS["079"]`, `+66` 行）、`tests/test_dsh_079_tool_todo.py`、`docs/plans/079-dsh-tool-todo.md`
- **独立复审会话**：`e7918d01-5c06-457e-b6b7-a78ff0cfc10e`（只读 `self` subagent）

## R1 复审（基线 `30e9a77`）

- **判定**：`VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 4`）
- **核验要点**：
  1. **上游 blob 与契约一致**：全部 8 项上游 blob SHA（`package.json`, `src/{index,types,client}.ts`, 4 份 spec）精确匹配冻结提交 `9c2670d3bce5275e0d1610272958121af87787bb`；`upstream/dsh.lock` 与 3 份 TOML 映射 `rust_ffi = false`、`status = "ported"`、零 `[gaps]`、`scc_deferred_sources = []`，`client.toml` 无 `[[symbols]]`。
  2. **语义逐行对齐**：
     - `PLUGIN_NAME = "tool-todo"`、`tool_todo_inject()`（`["tools", "sessionProjections"]`）、`tool_todo_config_schema()`（`allowParallelInProgress` 必填布尔）、`apply(ctx, config)`（先注册 `todos` 投影再注册 `todo_write` 工具）、`tool_todo_plugin()`（无多余 `default`）。
     - `todos` 投影：`stateVersion: 2`, `init: () => null`, `todo/write` 替换、`turn/start` 清空、其他事件保留引用、`wire.summary: false`。
     - `todo_write` 工具：`DESCRIPTION_HEAD`/`PARALLEL`/`SINGLE`/`TAIL` 逐字对齐、`parameters` 与 `output.schema` 全部层严格 `additionalProperties: false`、`render` 与 `presentCall` 逐字对齐、`tt_to_todo_list`（trim / 空串 / `js_json_stringify` 去重 / 单与并行 `in_progress` 校验）、非 agent 调用拒收文案、克隆输出与计数。
  3. **纯净度与仓规**：零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、全部跨包导入经 `<pkg>.index.*`、`JsCallable`（`TtCb`）严格 2 字段、`TAG_*` 常量精确匹配 `vendor/cosmokit/src/misc.at:5-20`、14 份变动文件全 LF-only、`verify.py` 仅净增 `66` 行。
  4. **收据核对**：`p079_src/source-check.json` 与 `p079_cmp/compare-receipt.json` 中 5 份 SHA-256 与提交 `30e9a77` 完全一致；全部 8 exits 为 `0`，`vitest=33/33`, `pending=0`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `binary_sha256=f558571ff15e852454684a0394fa66e30a820a867f45c310805b497ccc8d64b5`，`ts_resolved_imports` 覆盖 `packages/todo/tool-todo/src/index.ts`。
  5. **变异与回归**：`tests/test_dsh_079_tool_todo.py` `3/3 OK`（2 负控 + 5 语义变异全击杀），`tests/test_dsh_011_verify_contract.py` `4/4 OK`，跨计划回归 `078` (`48/48`)、`058` (`208/208`)、`053` (`81/81`) 全绿。

## Non-Blocking Notes（4 项）

1. **[N1]** `packages/todo/tool-todo/src/index.at:87-89` `tt_is_ws` 覆盖 ASCII + NBSP/BOM/LS/PS，未含较罕见 Unicode `Space_Separator` 码位（如 `U+3000`）。
2. **[N2]** `packages/todo/tool-todo/src/index.at:126-148` `tt_parse_todos_projection` 返回原对象未剥离未知多余键（`todo_write` 工具边界已有 `additionalProperties: false` 拦截）。
3. **[N3]** 双端探针未直接调用 `todos_projection_schema().parse(...)`（仅经由 `sessionProjections.register` 间接注册）。
4. **[N4]** `upstream/dsh.lock:2500` `expected_type_imports` 含两条 `"./types.ts"`，与上游 `index.ts` 两处类型引用一一对应。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 4
```
