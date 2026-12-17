# PLAN-030 交付报告 · Loader 解析器、内置适配、入口桶与 Group 包

> 2026-12-17。[归档 Plan](../plans/archived/030-dsh-loader-index-group.md) · [独立复审](../reviews/030-dsh-loader-index-group.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-a--装配底座loader--group--timer--logger-console--include) · [resolve 映射](../../upstream/maps/vendor/loader/src/resolve.toml) · [internal 映射](../../upstream/maps/vendor/loader/src/internal.toml) · [index 映射](../../upstream/maps/vendor/loader/src/index.toml) · [group 映射](../../upstream/maps/vendor/group/src/index.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `vendor/loader/src/resolve.ts`（blob `6d5aadcf8beb56c883f955d287fd2326152a34ce`）
  - `vendor/loader/src/internal.ts`（blob `322fbceb6aaa5df3cbad9d6b32043870bd810802`）
  - `vendor/loader/src/index.ts`（blob `ac575274558d6f3b4eeba4c9ad41d4256f4cb942`）
  - `vendor/group/src/index.ts`（blob `cf273741597ed234a8a0b51d7e707c42c79963ac`）
  - 原测 `scripts/cordis-loader-resolve.spec.ts`（5 tests，blob `44febb061d2e8216bbfff3fbe2fa78ed748e0e59`）
- **阶段里程碑**：本计划闭合 `@deepseek-ai/cordis-plugin-loader` 9/9 源文件与 `@deepseek-ai/cordis-plugin-group` 1/1 源文件（含独立包 [`vendor/group/pac.at`](../../vendor/group/pac.at) 及许可证 `upstream/licenses/group-LICENSE`），对接下一计划 `PLAN-031`（`vendor/timer` + `vendor/logger-console`）。

## 交付范围

- **项目作用域 ESM 解析与宿主桥接（[`vendor/loader/src/resolve.at`](../../vendor/loader/src/resolve.at) + [`config_runtime.at`](../../vendor/loader/src/config_runtime.at)）**：
  - 落地 `HELPER_GITIGNORE`、`HELPER_RESOLVE_MJS`、`find_scope`、`resolve_scope`、`resolve_relative_url`、`host_import_module` 与 `create_resolve`。
  - 通过可注入 `ResolveHost` 桥接同步与 `JsPromise` 异步文件系统/导入回调（`run_create_resolve_from` 混合同步/异步状态机按步推进且仅在真实 pending Promise 时挂接 `promise_then`），同步抛出或异步拒绝均安全回退 `undefined`，且在 `cache[scope]` 严格复现冻结 RC `9c2670d3` 行为；并在 `config_runtime.at` 接通无 `loader.internal` 时 `EntryTree.import` 的相对路径直连与裸包名 `create_resolve` 回退。
- **Node 内部加载器分类适配（[`vendor/loader/src/internal.at`](../../vendor/loader/src/internal.at)）**：
  - 交付 `ModulePhase`（`SOURCE=1` / `EVALUATION=2`）、`ResolveResult` / `LoadResult` / `ModuleRequest` 类型与 `ModuleLoader`（`classify_module_loader` 按 Node `>=22` 及 `getOrCreateModuleJob`/`getModuleJobForImport` 判定 `'v2'`/`'v1'`/`undefined`，`from_internal` / `from_internal_with` / `reset_cache` 维持 `_cached_loader_box` 单例缓存）。
- **Loader 服务与 Group 包（[`vendor/loader/src/index.at`](../../vendor/loader/src/index.at)、[`vendor/group/pac.at`](../../vendor/group/pac.at)、[`vendor/group/src/index.at`](../../vendor/group/src/index.at)）**：
  - `loader.index` 完整重导出 6 个配置与内部模块（`config_entry`、`config_group`、`config_isolate`、`config_tree`、`config_utils`、`internal`），提供 `Loader` 服务（`baseUrl`、`envData`、`Service.tracker`、`ctx.reflect.provide('loader', ..., this[Service.check])`、`internal/config` 失败跟踪、`internal/commit` `simplify` 提交、`internal/update` `reload` 日志、`internal/plugin` 8 种自销毁过滤分支、`ctx.plugin(isolate)`、`showLog`、`locate`、`exit`、`unwrapExports`）。
  - 独立 `group` 包声明 `cosmokit`/`schemastery`/`cordis`/`loader` 依赖并默认/命名重导出 `loader.index.Group`。
- **映射、验证合同与双端测试**：更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."030"]`）、4 份 TOML 映射与 `[gaps]`（含 `config/tree.toml` 同步）、[`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["030"]` + `scripts/cordis-loader-resolve.spec.ts`）、[`loader-index-group.ts`](../../tools/dsh/probes/loader-index-group.ts)、[`loader-index-group-types.ts`](../../tools/dsh/probes/loader-index-group-types.ts)、[`loader_index_group.spec.at`](../../vendor/loader/tests/loader_index_group.spec.at) 及 [`test_dsh_030_loader_index_group.py`](../../tests/test_dsh_030_loader_index_group.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | `scripts/cordis-loader-resolve.spec.ts` | **`vitest = 5/5`**（`vitest_total_count=5, vitest_pending_count=0`，0 改写、0 跳过） |
| **双端行为对照（TS RC vs Auto A2R）** | [`loader-index-group.ts`](../../tools/dsh/probes/loader-index-group.ts) vs [`loader_index_group.spec.at`](../../vendor/loader/tests/loader_index_group.spec.at) | **`compare 030` `auto_cases=4, traces=8, first_diff=null`**（`type_probe=0`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS\|4`）；涵盖 `Loader` 安装/代理/unwrap/locate/showLog/group 包、表达式插值/`simplify` 提交/`Service.check` 拦截、`internal/plugin` 8 分支与 `volatile` E2E、及 `resolve` 多域/异步拒绝/缓存/`EntryTree.import` 回退与 `ModuleLoader` 分类 |
| **来源、单测、变异与跨包消费** | [`test_dsh_030_loader_index_group.py`](../../tests/test_dsh_030_loader_index_group.py)、`wt-guard` | `check-source 030` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=16`）；`unittest` **`4/4 OK`**（含 4 项变异负控与 `tsc`/Auto 正反跨包消费，主分支合入后再度全跑复验）；零 `use.rs` / 零 `extern "C"`、`CROSS_PKG_IMPORTS_OK`、`wt-guard` `clean` |
| **跨期回归（V-05）** | `010`、`027`、`028`、`029`、`011` | `010` / `027` / `028`（`11/11` Vitest）/ `029`（`check-source` + `compare` `4 cases / 8 traces first_diff=null`）/ `test_dsh_011_verify_contract.py`（`4/4 OK`）全部通过 |

## 提交记录（`plan-030-dev`）

| 提交 | 内容 |
|---|---|
| `711206e` | `feat(dsh-030): port cordis-plugin-loader resolve/internal/index and cordis-plugin-group`（第 1 轮复审基线） |
| `2972f19` | `fix(dsh-030): wire EntryTree.import resolve fallback, async ResolveHost promises, and TOML gaps`（第 2 轮复审通过 `blocking_findings: 0`） |
| 收尾文档提交 | T-06 独立复审报告（[`030-dsh-loader-index-group.md`](../reviews/030-dsh-loader-index-group.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1 SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/030-dsh-loader-index-group.md`](../plans/archived/030-dsh-loader-index-group.md) |
