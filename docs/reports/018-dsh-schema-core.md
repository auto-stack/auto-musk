# PLAN-018 交付报告 · Schemastery 构造、解析与标准验证接口

> 2026-12-15。[归档 Plan](../plans/archived/018-dsh-schema-core.md) · [独立复审](../reviews/018-dsh-schema-core.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-b--schemastery-与首个跨包配置消费者) · [index 映射](../../upstream/maps/vendor/schemastery/src/index.toml)

## 基线与前置能力补齐

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）；源文件 `vendor/schemastery/src/index.ts`（blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`），许可证 [`upstream/licenses/schemastery-LICENSE`](../../upstream/licenses/schemastery-LICENSE) 与上游 `vendor/schemastery/LICENSE` 字节一致（SHA-256 `034fb52b1d57360ecbae6cb1632a88f86fd7c3d3f5631a5f082710203dda0be7`，1071 字节）。
- **设计 §4 多包 `pac.at` `dep` 能力补齐**（先于 `PLAN-018` 合入各自 `master` 并重编译 `D:/autostack/auto-man/target/debug/auto.exe`）：
  - `D:/autostack/auto-lang`（`7a3090417d0606f2ba10d16721ff3a6f614f2907`）：新增 `transpile_multi_package_rust` 与 `transpile_multi_package_rust_with_context`（规范 `(package, id)` 排序、重名包校验、`entry_id = "{entry_package}::{entry_module}"`），`auto-lang-ace-host` 单测 `9/9` 通过（含 `multi_package_same_module_name_and_pub_use_reexport_transpile`）。
  - `D:/autostack/auto-man`（`0ad75870c7a0a3329943293d089c1bf44d5b9282`）：落地 `parse_pac_local_deps`、`discover_project_with_deps`、`collect_target_modules_with_deps` 与 `MultiPackageRustRenderer`，`rust_engine` 单测 `7/7` 通过（含 `dsh_018_discover_project_with_deps_handles_same_module_name_transitive_and_diamond`），实测 `vendor/cosmokit` 多包 `engine == "a2r"`、`legacy_dispatches == 0`。

## 交付范围

- **Schemastery 包与纯 Auto 核心实现（[`vendor/schemastery/pac.at`](../../vendor/schemastery/pac.at) / [`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at)）**：
  - [`vendor/schemastery/pac.at`](../../vendor/schemastery/pac.at) 声明 `dep "cosmokit" { path: "../cosmokit" }`；[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at) 仅从 `cosmokit.index.*` 桶入口导入（零 `use.rs`、零 `extern "C"`、零 reparse point）。
  - 实现 `Schema` 构造器（`from_options`/`of_type`/`clone_node`）、全局共享单调递增 `uid`、`Schema.extend`（同名覆盖、旧版本保留、方法绑定与自定义 resolver 注册）、`Schema.resolve` 主干（`ignore` 先于 `required`/`default`、`is_nullable` 下克隆 `fallback`、`loose` 仅捕获解析异常而不吞掉未实现类型 `ValidationError`、`ResolveResult` 区分单值与 `[value, adapted]` 二元返回）、`schema_callable`/`schema_bind_to_string` 与 `Schema.any`。
  - 实现 `ValidationError`（基于 `Symbol.for("ValidationError")` 识别跨模块异常、拒绝仅伪造 `name` 的普通对象、保留原 `options.path` 引用及 `Symbol` 片段格式化为 `[Symbol(Symbol(...))]`、`take_thrown_error`）与 `~standard` 标准校验接口（`StandardIssue`/`StandardResult`/`StandardSchemaProps` 及 `standard_validate_with`）。
- **验证驱动与类型/消费映射（[`tools/dsh/verify.py`](../../tools/dsh/verify.py) / [`upstream/dsh.lock`](../../upstream/dsh.lock) / [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml)）**：
  - `tools/dsh/verify.py` 登记 `PLAN_SPECS["018"]`，支持 Node `node:module` RC ESM loader（输出 `ts-resolved-imports.json` 验证工作区解析）、`tsconfig.typeprobe.json`、`auto_pac_deps` 真实多包 staging（输出 `auto_consumed_files`）与 `[package_imports]` 桶约束强校验。
  - `upstream/dsh.lock` 注册 `[leaves."018"]`；`upstream/maps/vendor/schemastery/src/index.toml` 登记 20 项 `[[symbols]]`、`[package_imports]`、分批转交项（`[deferred]` `plan_019`～`plan_022`）及 `[gaps].first_class_closure_table`。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **新增双端探针（TS RC vs Auto A2R）** | `schema-core.ts` / `schema-core-consumer-b.ts` vs `schema-core.spec.at` / `schema_core_consumer_b.at` | **`compare 018` `auto_cases=3, traces=13, first_diff=null`**（`engine="a2r"`, `legacy_dispatches=0`）；TS 侧 `@deepseek-ai/schemastery` 解析至 `vendor/schemastery/src/index.ts`，`@deepseek-ai/cosmokit` 解析至 `vendor/cosmokit/src/index.ts` 及 6 个子模块；Auto 侧消费 `cosmokit`（`pac.at` + 7 源码）+ `schemastery`（`pac.at` + `index.at`）+ 2 消费模块 |
| **上游 `vitest` 现状** | 冻结 RC `vendor/schemastery` 上游原测 | **`vitest=skip(probe)`**（`PLAN-018` 为 `index.ts` `core` 切片，完整 `vendor/schemastery` 原测将在后续 `019`～`022` 逐批接通并由 `022`/`023` 收口对照） |
| **单端对照（类型与负控）** | `tools/dsh/probes/schema-core-types.ts`、`tests/test_dsh_018_schema_core.py`、`T-06` 独立外部消费者包 | TS `tsc` 负控 3/3 拒绝 + Auto 跨包正控 1/1 通过 & 负控 3/3 拒绝；V-04 4 次变异负控（绕桶、断依赖、`name` 判错、丢 `adapted`）均按预期拒绝或报 `divergence`；`T-06` `$env:TEMP` 独立消费者包实测伪造对象与跨模块 `ValidationError` 双全通 |

## 提交记录（`plan-018-dev`）

| 提交 | 内容 |
|---|---|
| `7b7c1ff` | `dsh(018): implement schemastery core, standard interface, and multi-pkg checks`（14 files, +2637/-33；T-06 复审绑定基线） |
| 后续文档提交 | `T-06` 独立复审报告（[`018-dsh-schema-core.md`](../reviews/018-dsh-schema-core.md)）、本交付报告、`docs/designs/014-native-harness.md` 索引更新、`docs/roadmaps/native-harness.md` 回标与归档 [`docs/plans/archived/018-dsh-schema-core.md`](../plans/archived/018-dsh-schema-core.md) |

## 实测命令

1. `python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness` & `compare 010 --repo D:/github/deepseek-harness` -> **`check-source PASS`** (`symbols=41`)、**`compare PASS`** (`auto_cases=4, traces=4, first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`)
2. `python -B tools/dsh/verify.py check-source 018 --repo D:/github/deepseek-harness` & `compare 018 --repo D:/github/deepseek-harness` -> **`check-source PASS`** (`symbols=20`)、**`compare PASS`** (`auto_cases=3, traces=13, first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`)
3. `python -B -m unittest -v tests/test_dsh_010_cosmokit_index.py tests/test_dsh_018_schema_core.py` -> **`Ran 9 tests in 1595.787s — OK`**（T-05 回归；T-06 独立复审在 `7b7c1ffc5e8eb60b856419e3fc58078a76c6ba91` 复跑 `Ran 9 tests in 1592.341s — OK`）
4. `T-06` 独立复审（[`018-dsh-schema-core.md`](../reviews/018-dsh-schema-core.md)，`$env:TEMP` 独立消费者包双错误注入实测 `PROBE_A` & `PROBE_B` 通过、`engine=="a2r"`、`legacy_dispatches==0`）-> **`outcome: pass`**，**`blocking_findings: 0`**（另记录 2 项非阻塞提示供 `019`～`022` 沿用：`Schema.from_options` 的 `meta` 假值对齐及 `[gaps].first_class_closure_table` 边界）
5. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-018/auto-musk` -> `wt-guard: clean`

## 转交下一计划（`PLAN-019`）

- 完整 `[deferred].plan_019`～`plan_022` 清单已登记于 [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml)；[`PLAN-019`](../plans/019-dsh-schema-primitives.md) 将基于当前 `Schema` 核心与 `Schema.extend` 接入基础校验器、数值步进约束与 bitset。
