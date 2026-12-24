# PLAN-103 交付报告 · `@deepseek-ai/dsh-agent-preset-registry` 挂载与注册表服务（第 2/2 片，闭合 8/8）

- **状态**: 已完成并通过独立只读复审（R1 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 4`）
- **功能提交**: `e9a4d08`（`plan-103-dev`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/preset/agent-preset-registry/src/{mount,index}.ts`（整包 8/8 闭合，`scc_deferred_sources = []`；与 `PLAN-102` 合计 Vitest `50/50`）
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包导入严格走桶导出 `*.index.*`；全部 11 文件 LF-only）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 103` | `PASS`（`manifests=397`, `vendor=9`, `symbols=18`, `scc_deferred_sources=[]`） |
| `compare 103` | `PASS`（Vitest `44/44`, `pending=0`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `a2r_dispatches=1`, `legacy_dispatches=0`, `auto_rt_budget=33554432`, `bin_sha256=a0773f69bfbabf5b`） |
| `test_dsh_103_agent_preset_registry.py` + `011` | `7/7 OK`（`Ran 7 tests in 1668.474s -> OK`，2 负例 + 5/5 非等价变异被杀 + 4/4 verify 契约） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 4`（子代理 `7e95bb0c-4221-489a-986d-b7e6b15fc8c4`） |

## 关键记录

- **实现与验证修复**：
  - `upstream/dsh.lock` 对齐 `verify.scan_ts_imports` 精确顺序与重导出重复项；`mount.toml` 按 `ptc.toml` 惯例指向主测 `registry.spec.ts`；`PLAN_SPECS["103"]` 锁定上游实跑 Vitest `44/44`（含 `registry.spec.ts`、`mount.spec.ts`、`tool-executors.spec.ts`）并配置 `auto_rt_budget=33_554_432`（`PLAN_SPECS["060"]` 原样保留未改）。
  - `index.at`：移除与 `pub use` 重复的私有 `use`、重命名 `apr_join_scope`、`select_run` 补齐 `JsVal.of_str(agent_preset)`、`AgentPresetRegistry.create` 通过 `owner_js.reflect.set("agentPresets", wrapped)` 注册代理实例以支持动态 `defaultId`、`apr_has_order` + `apr_row_cmp` 消除 `1.0d / 0.0d` (`trap:DivByZero`)、修正两处 `!expr.same_ref(...)` 优先级陷阱。
  - `mount.at`：将 `mt_clone_key(keys.get(i))` 改为就地字段构造避免视图逃逸；`mt_err_to_string` 使用 `js_number_to_string` / `toString`；抽取 `mt_call_fiber_await` 消除 `while` 内 `continue` 与 `try/catch`（规避 `verify.block-structure` 不可达块）。
  - 双端探针对齐：移除 `promise_all_settled`、将 `parent_apply`/`leak_iso_apply` 改为无重入 `promise_then` 链、`Group.ctor()`、`case_1` step 2 按上游 `mount.spec.ts:127` 在注入 `'loader'` 的插件内创建作用域、`kept_subtree`/`kept_subgroup` 按 `TAG_UNDEFINED` 判等、`doc_test` `id` 对齐上游 `registry.spec.ts:122` 为 `'windows-only'`（信息性备注：`vendor/include` `is_plain_yaml_safe_str` 未列 YAML 1.1 布尔词 `'off'`，而 `js-yaml` 会给 `'off'` 加单引号）。
- 4 项非阻塞记录（`order: NaN` 排序、`compositionInventory` 预取 `defaultId`、UTF-16 `str_cmp` 与 `localeCompare` 差异、结构化 `mt_is_error_like`）见复审报告。
