---
plan_id: PLAN-039
status: in_progress
feature_name: R3-B App-Boot Config-Schema 投影引擎（types / native / pattern / projector / document）
author: [Antigravity]
created_at: 2026-12-18
updated_at: 2026-12-18
plan_revision: 1
current_step: 2
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-039 · R3-B App-Boot Config-Schema 投影引擎（`@deepseek-ai/dsh-app-boot` `config-schema` 第一批）

## 0. 变更摘要

R3-B 第七片（`@deepseek-ai/dsh-app-boot` 第二批无环核心子系统），按冻结基线 `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）以纯 Auto 原生交付 `packages/boot/app-boot/src/config-schema/` 首批 5 份无环源文件（合计 797 行 TS，对应 2 份 Vitest 原测合计 `117/117` 项通过）：
- `packages/boot/app-boot/src/config-schema/types.ts`（blob `7aa72519979586713288599b222579f5fadbb95b`，95L）
- `packages/boot/app-boot/src/config-schema/native.ts`（blob `109bf733d7517846a23b277efd697846ef696e4a`，16L）
- `packages/boot/app-boot/src/config-schema/pattern.ts`（blob `475a05f3a39bb5a101a418324e6e0b2c870b9649`，62L；`config-pattern.spec.ts` 27/27）
- `packages/boot/app-boot/src/config-schema/projector.ts`（blob `66999ec0a5b306fb4cf06e4cc3d85afddb7f658e`，455L；`schemastery-json-schema.spec.ts` 90/90）
- `packages/boot/app-boot/src/config-schema/document.ts`（blob `70428c6671be6c77d110abe4f9687f8ae46d2270`，169L）

## 1. 目标

- 在 `packages/boot/app-boot/` 中新增 5 个纯 Auto 模块：
  - `src/config_schema_types.at`：`ConfigSchemaTarget`、`ConfigSchemaDiagnostic`、`ConfigSchemaEntry`、`ConfigSchemaDump`、`InputSchema`、`NodeProjection`、`ConfigProjection` 及 `JsVal` 投影构造/读入辅助。
  - `src/config_schema_native.at`：`NativeConfigSchema` 类型契约与 `is_native_config_schema`（判定 `Schema` 构造器 / `Symbol.for("schemastery")` 或函数实例上的 `uid`/`type`/`meta` 形态）。
  - `src/config_schema_pattern.at`：`create_pattern_check` 与 `check_pattern_portable`——纯 Auto 实现 ECMA-262 RegExp 双模式（`unicode=false` 与 `unicode=true`）词法/语法解析、等价 AST 规范化比较与 `portableAlternative` 逐分支降级重写（覆盖标志拒绝、`^`/`$`/`\b`/`\B`/环视/反向引用/字面转义/十六进制 `\xHH` 与 Unicode `\uHHHH`/`\u{H}`/控制转义 `\cX`/十进制转义 `\0`/量词/字符类范围与预定义类 `\d\D\s\S\w\W`/Unicode 属性 `\p{...}`/孤立代理项与非 ASCII）。
  - `src/config_schema_projector.at`：`LOADER_EXPRESSION_SCHEMA`（`loader_expression_schema()`）、`create_config_projector`——实现 `validateVolatilePlacement`、懒加载链解析（单次调用缓存、`loose` 与跨链共享 `metadataEffects`）、`constant` 继承键 `patternProperties` 保护、`jsonValue` 严格 JSON/循环/getter/accessor 检查、各类型（`any`/`never`/`const`/`boolean`/`string`/`number`/`object`/`array`/`dict`/`tuple`/`union`/`transform`/unsupported）投影、`expressions` 仅值位置包 `{ $ref: '#/$defs/loaderExpression' }`、`nullable`、`descriptions` 多语提取、`x-cordis` 元数据与 `limitations` 归属、递归目标提升 `$defs` 及内建核心 JSON Schema 2020-12 字面默认值自校验器（覆盖 `default` 写入后对 `core` 的 `acceptsMissing` 静默判定，含 Unicode 码点 `minLength`/`maxLength`、有限数值与 `multipleOf`/`minimum`/`maximum`、`items`/`minItems`/`maxItems`/`prefixItems`、`properties`/`required`/`additionalProperties`/`propertyNames`/`patternProperties`/`not`/`const`/`enum`/`anyOf`/`type`）。
  - `src/config_schema_document.at`：`collect_targets`、`target_key`（含动态目标去重与 `~1`/`~0` JSON Pointer 转义）、`collected_targets` 与 `build_config_schema_document`（按 `collected` 遍历 `resolveConfigSchemaTargets` 收集目标、多目标引用共享/不投影 `target: 'plugin:*'`、`mergeTargets` 与 `merge_limitations` 去重、`prefix: 'config'` 与 `prefix: 'target' + index` 隔离定义）。
- 更新 `upstream/dsh.lock`（`[leaves."039"]` + 4 条 `scc_peer_sources`）、新增 5 份 TOML 映射、扩展 `tools/dsh/verify.py`（`PLAN_SPECS["039"]`）、新增 `tools/dsh/probes/app-boot-config-schema{,-types}.ts`、`packages/boot/app-boot/tests/app_boot_config_schema.spec.at`（4 cases × 2 steps = 8 traces）与 `tests/test_dsh_039_app_boot_config_schema.py`（含 4 组语义变异与正反对照）。

## 2. 架构方案

1. **零原生绑定纯 Auto**：严格零 `use.rs` / `extern "C"`，跨包 `use` 仅经 `cosmokit.index.*` 与 `schemastery.index.*`，以及 `packages/boot/app-boot/src/config_schema_*.at` 同包同行模块；完全独立实现 ECMA-262 regex 解析与 JSON Schema 2020-12 核心字面默认值校验器，不依赖外部 FFI。
2. **Worktree 与线性合入约束**：全部开发与测试在 `D:/autostack/.wt/musk-039/auto-musk`（分支 `plan-039-dev`）执行；收尾按 `wt-guard` -> `git rebase main` -> `wt-guard` -> `--ff-only` 合回 `main`。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与冻结 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。

## 4. 任务拆分

- **T-01**：建立工作树、验证 `wt-guard`、核对 `Object.prototype` 自有属性表、起草计划书与更新 Roadmap 状态。
- **T-02**：纯 Auto 实现 `config_schema_types.at`、`config_schema_native.at`、`config_schema_pattern.at`、`config_schema_projector.at`、`config_schema_document.at`。
- **T-03**：补齐 `upstream/dsh.lock`、5 份 TOML 映射、`tools/dsh/verify.py` `PLAN_SPECS["039"]`、双端探针 `app-boot-config-schema{,-types}.ts`、Auto 轨迹用例 `app_boot_config_schema.spec.at` 与验收测试 `test_dsh_039_app_boot_config_schema.py`。
- **T-04 & T-05**：运行 `check-source 039`、`compare 039`（`117/117` Vitest + `8` traces 全同）、`unittest tests/test_dsh_039_app_boot_config_schema.py -v`（4/4 OK）、V-05 回归（`compare 010`/`022`/`027`/`038`、`test_dsh_011_verify_contract.py`）、纯净扫描与 `wt-guard`，提交干净基线。
- **T-06**：派遣独立只读 `self` 复审 subagent 核查已提交基线，取得 `VERDICT: PASS`（`blocking_findings: 0`）。
- **T-07**：产出正式复审 `docs/reviews/039-dsh-app-boot-config-schema.md`、交付报告 `docs/reports/039-dsh-app-boot-config-schema.md`，更新 `docs/designs/014-native-harness.md` 与 `docs/roadmaps/native-harness.md`，归档计划书，`wt-guard` + `rebase main` + `wt-guard` + `--ff-only` 合回并复验 `main`。
