# PLAN-057 独立复审报告 · `@deepseek-ai/dsh-tools` 错误码、展示类型、事件声明、契约、执行器抽象与 Schema 校验（第 1/2 片）

- **复审结论**：**`PASS`**
- **blocking_findings**：`0`
- **non_blocking_findings**：`5`
- **被审提交**：`71f74e6`（分支 `plan-057-dev`，worktree `D:/autostack/.wt/musk-057/auto-musk`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：`PLAN-057 Independent Reviewer`（`61d91016-8662-41ca-af88-d6eeb30d4279`，只读）

## 已核验通过项

- **逐行语义审计（7/10 源文件 vs 固定 RC5；`batch.ts`, `pipeline.ts`, `index.ts` 推迟至 `PLAN-058`）**：
  - `error_codes.at` vs `error-codes.ts`（`1038854a96ee82c05384b6b499def632b119c2f9`）：5 项常量与 `ApprovalErrorCode` 精确对齐。
  - `presentation.at` vs `presentation.ts`（`8d8aa8ac24afc90002abd16c8a157ac2e57a43eb`）：22 项导出类型/接口标记齐全。
  - `events.at` vs `events.ts`（`f736de89084686bc5020079b26cbc174bc2096d2`）：Cordis `Events` 模块增广标记准确（上游无运行时导出）。
  - `contracts.at` vs `contracts.ts`（`51597b41077a5d1258e1ed16b46c279b5c77904d`）：3 项常量与 4 项 `HarnessError` 子类（`ToolActivationError`/`TOOL_ACTIVATION_FAILED`, `ToolNotFoundError`/`UNKNOWN_TOOL`/`reachableFrom`, `ToolContextUnavailableError`/`TOOL_CONTEXT_UNAVAILABLE`, `ToolOutputError`/`INVALID_TOOL_OUTPUT`/`.violations`）精确对齐。
  - `executor.at` vs `executor.ts`（`a1bdd2d7a23a16c278cbd9429f38f1163a9f834d`）：`ToolBatchExecutionError`（`.cause`/`.partial`）与 `ToolExecutorUnavailableError`（`TOOL_EXECUTOR_UNAVAILABLE`）精确对齐。
  - `json_schema.at` vs `json-schema.ts`（`c064fb294c7bb6349befc825699e3dc841766d30`）：`JsonSchemaError`（`UNSUPPORTED_SCHEMA`）、`is_plain_json_record`、`is_json_schema_record`、`is_plain_json_array`（`arr_get_raw_slot(i).tag() == TAG_HOLE`）、`js_is_json_number` / `js_is_integer_value`（含 `|f| >= 2^52`、排 `-0`/`NaN`/`±Infinity`）、非递归栈安全遍历顺序、环检测、`oneOf` 精确单匹配、`enum`/`const`、`required`、`additionalProperties: false` 与异常隔离（`catches`）均精确对齐。
  - `schema.at` vs `schema.ts`（`eb6b6f30f9115d3e5c3f19cd1b6b869b0e2cffb2`）：`ToolArgsError`（`INVALID_ARGS`）、`define_data_descriptor` 安全写入 `__proto__`、`define_tool` `timeoutMs` 校验与软校验回调、`project_tool_schema` `snapshot_json_value` 分离均精确对齐。
- **`TAG_*` / `OBJ_*` 常量、纯净度与卫生**：
  - 全部常量与 `vendor/cosmokit/src/misc.at:5-23` 精确一致（`0..7, 9..15, OBJ_PLAIN=0`）。
  - `packages/core/tools/` 零 `.rs`、零 `use.rs`、零 `extern "C"`；全部跨包 `use` 仅经 `<pkg>.index.*`；`SchemaCb` 与 `SpecCb` 均为 2 字段；全部 23 个受检文件 LF-only（`0` CRLF）。
  - `upstream/dsh.lock` `[leaves."057"]` 与 7 份 `.toml` 映射均与固定 RC5 一致。
- **复审独立运行命令结果**：
  - `check-source 057`：`manifests=397`, `vendor=9`, `symbols=66`, `scc_deferred_sources=["packages/core/tools/src/batch.ts", "packages/core/tools/src/pipeline.ts", "packages/core/tools/src/index.ts"]`（exit 0）
  - `compare 057`：`vitest=36/36`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=2761c16ac6c28c81`（exit 0）

## 非阻塞观察（`non_blocking_findings: 5`）

1. `packages/core/tools/src/json_schema.at:415`：注解属性读取（`js_gp`）在 `js_safely_is_json_value` 的 `try/catch` 之外，若注解属性本身是抛错 getter/Proxy `get` trap 会直接向外抛错。
2. `packages/core/tools/src/json_schema.at:124-169`：`is_plain_json_record` / `is_json_schema_record` / `is_plain_json_array` 未对 `get_proto()` / `own_keys()` 包 `try/catch`。
3. `packages/core/tools/src/json_schema.at:149,157`：`JsVal.tag()` 已将 `JS_FROZEN_ARRAY (9)` 归一化为 `JS_ARRAY (5)`，且 `own_keys()` 对数组恒返回 `[]`。
4. `packages/core/tools/src/schema.at:638-643`：`define_tool` 直接挂接 `options.output.render` / `presentationMeta` 而未外包闭包。
5. 未被引用的私有辅助定义：`js_str_list_has`、`js_int_list_has`、`js_is_one_of_sibling`（`json_schema.at`）与 `TAG_OBJECT`（`schema.at`）。
