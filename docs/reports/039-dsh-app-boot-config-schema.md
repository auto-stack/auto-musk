# PLAN-039 交付报告 · App-Boot Config-Schema 投影引擎（`@deepseek-ai/dsh-app-boot` `config-schema` 第一批）

> 2026-12-18。[归档 Plan](../plans/archived/039-dsh-app-boot-config-schema.md) · [独立复审](../reviews/039-dsh-app-boot-config-schema.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-b--启动装配命令行与设置cmdline--app-boot--config-editor--settings)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-app-boot`（`package.json` blob `0904a5ad462343d00c6799fbe665d0981a3acb50`，version `0.2.2-rc.5`）`config-schema` 首批 5 份无环核心文件（797 行 TS，2 份 Vitest 合计 `117/117` 项）。
- **阶段定位**：**R3-B 第七片**（`app-boot` 第二批无环核心子系统，衔接 `PLAN-010`/`022`/`027`/`038`），为 `PLAN-040`（`profile-resolution` / `package-meta` / `compatibility-preflight`）与 `PLAN-041`（`config-schema/{collect,index}`、`profile*`、`index` 收口）提供 Schema 识别、正则可移植性判定、JSON Schema 2020-12 投影与文档拼装能力。

## 交付范围

- **纯 Auto `packages/boot/app-boot/` 新增 5 份 `src/config_schema_*.at`**：
  - [`config_schema_types.at`](../../packages/boot/app-boot/src/config_schema_types.at)：`ConfigJsonSchema`、`ConfigJsonSchemaObject`、`ConfigSchemaDiagnostic`、`ConfigSchemaEntry`、`ConfigSchemaDump`、`CollectedConfigEntry`、`NativeConfigSchema`。
  - [`config_schema_native.at`](../../packages/boot/app-boot/src/config_schema_native.at)：`is_native_config_schema`（沿原型链检查 `Symbol.for("schemastery") === true`、字符串 `type` 及非函数非空 `object` 类型 `meta`）。
  - [`config_schema_pattern.at`](../../packages/boot/app-boot/src/config_schema_pattern.at)：`check_pattern_portable` 与 `create_pattern_check`——零 FFI 纯 Auto 双模式（`unicode=false` / `unicode=true`）ECMA-262 正则解析器、平铺整数索引 AST（`RxParser`）、结构签名等价比对及 `bmp_only`/`broad_set`/`portable_alternative` 可移植性判定，支持 `\p{...}` 二元属性与 `gc`/`General_Category` 值校验。
  - [`config_schema_projector.at`](../../packages/boot/app-boot/src/config_schema_projector.at)：`loader_expression_schema`、`ConfigProjection`、`create_config_projector` 与内建 `validate_json_schema_2020`（支持 `$defs`/`$ref`、UTF-16 码点长度、`patternProperties` V8 `Object.prototype` 继承属性防护、`strict` 字典隔离、`transform` 副作用加宽、单次缓存 `lazy` 构建及跨链共享 `metadataEffects`、`validate_volatile_placement` 约束、递归目标 `$defs` 提升与 `x-cordis` 注释保留）。
  - [`config_schema_document.at`](../../packages/boot/app-boot/src/config_schema_document.at)：`build_config_schema_document`（拼装 `entryMetadata`/`entryList`/`patchList`/`unknownConfig`/`includeConfig`/`includePatch`/`entry`/`patch` 规则、`dormant` 失活必填放行、同名多实现联合提示、按条目路径稳定排序诊断与 `x-cordis.complete` 汇算）。
- **验证基建与对照产物**：扩展 [`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["039"]`）、更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."039"]` + 4 条 `scc_peer_sources`）、新增 5 份 TOML 映射（[`upstream/maps/packages/boot/app-boot/src/config-schema/`](../../upstream/maps/packages/boot/app-boot/src/config-schema/document.toml)）、[`tools/dsh/probes/app-boot-config-schema.ts`](../../tools/dsh/probes/app-boot-config-schema.ts)、[`tools/dsh/probes/app-boot-config-schema-types.ts`](../../tools/dsh/probes/app-boot-config-schema-types.ts)、[`packages/boot/app-boot/tests/app_boot_config_schema.spec.at`](../../packages/boot/app-boot/tests/app_boot_config_schema.spec.at) 与 [`tests/test_dsh_039_app_boot_config_schema.py`](../../tests/test_dsh_039_app_boot_config_schema.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | 2 份 spec（`config-pattern` 27 + `schemastery-json-schema` 90） | **`vitest = 117/117` passed, `0` pending** |
| **双端行为对照（TS RC vs Auto A2R）** | [`app-boot-config-schema.ts`](../../tools/dsh/probes/app-boot-config-schema.ts) vs [`app_boot_config_schema.spec.at`](../../packages/boot/app-boot/tests/app_boot_config_schema.spec.at) | **`compare 039` `auto_cases=4, traces=8, first_diff=null`**（`exits.type_probe=0`、`engine="a2r"`、`legacy_dispatches=0`、修复提交 `bin_sha256=fd6e68df40a8412b` / 复审 `bin_sha256=1f4ae50f34a3f053`） |
| **来源、单测、变异与负控** | [`test_dsh_039_app_boot_config_schema.py`](../../tests/test_dsh_039_app_boot_config_schema.py)、`wt-guard` | `check-source 039` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=13`、`covered_source_count=68`）；全套 `unittest` **`4/4 OK`**（`604.590s`；含 `source_blob`/`test_blob`/非桶导入负控、4 项语义变异负控与 TS `type_probe` 负控）；零禁止项、`wt-guard` `clean` |
| **跨期回归（V-05）** | `010`、`022`、`027`、`038`、`011` | `compare 010`（`4` traces）、`compare 022`（`17/17` Vitest + `7` traces）、`compare 027`（`8` traces）、`compare 038`（`140/140` Vitest + `8` traces）与 `test_dsh_011_verify_contract.py`（`4/4 OK`，`167.682s`）全部通过 |

## 交接下一片（`PLAN-040`～`042`）

- **PLAN-040**：`packages/boot/app-boot/src/{profile-resolution/{legacy-links,resolver,worker-bootstrap,service},package-meta,compatibility-preflight}.ts`（6 文件）。
- **PLAN-041**：`packages/boot/app-boot/src/{profile,profile-plugins,profile-sanitize,profile-context,config-schema/{collect,index},index}.ts`（7 文件，收口 `app-boot` 22/22）。
- **PLAN-042**：`packages/boot/config-editor/src/index.ts` + `packages/settings/settings/src/{types,schema,index}.ts`（闭合 `settings` 4/4 与 R3-B）。

## 提交记录（`plan-039-dev`）

| 提交 | 内容 |
|---|---|
| `462fc17` | `plan-039: implement @deepseek-ai/dsh-app-boot config-schema projection engine` |
| `0e527be` | `plan-039: fix callable schema spread, function meta guard, and probe coverage`（独立复审 `blocking_findings: 0` 通过） |
| 收尾文档提交 | T-06 独立复审报告（[`039-dsh-app-boot-config-schema.md`](../reviews/039-dsh-app-boot-config-schema.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1 SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/039-dsh-app-boot-config-schema.md`](../plans/archived/039-dsh-app-boot-config-schema.md) |
