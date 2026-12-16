---
plan_id: PLAN-025
status: archived
feature_name: Cordis 运行时核（上）：Context、Reflect、Events 与 Logger
author: [Antigravity]
created_at: 2026-12-17
updated_at: 2026-12-17
plan_revision: 1
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-025 · Cordis 运行时核（上）：Context、Reflect、Events 与 Logger

## 0. 变更摘要

R2-C 第二片，前置为 `PLAN-024`（`vendor/cordis/src/utils.ts` -> `vendor/cordis/src/utils.at`）已复审并合入 `main`（`32daeb7`）。以纯 Auto 原生移植 `vendor/cordis/src/context.ts`、`reflect.ts`、`events.ts`、`logger.ts` 4 个上游核心运行时模块。由于这 4 个文件与尚待 `PLAN-026` 移植的 `fiber.ts`/`registry.ts` 构成强连通分量（SCC），本计划采用“无环共享运行时核 `vendor/cordis/src/runtime.at` + 4 个忠实公开门面 `context.at` / `reflect.at` / `events.at` / `logger.at`”方案，同时在 `tools/dsh/verify.py` 扩展可追溯的 `scc_peer_sources` 与 `scc_deferred_sources` 校验机制，为 `PLAN-026` 闭合 6 文件 SCC 奠基。

## 1. 目标

- 全部新增 Auto 代码留在 `vendor/cordis/src/`（`runtime.at`、`context.at`、`reflect.at`、`events.at`、`logger.at`），保持零 `use.rs`、零 `extern "C"`，且仅经 `cosmokit.index` 与 `utils` 导入。
- 逐符号等价实现：
  - `context.ts`：`Context` 根上下文构造（构造末尾清空 root fiber `_disposables`）、`extend(meta)`（保留 `symbols.shadow` 包装）、`isolate(name, label)`、`intercept(name, config)`、`symbols` 与 `[Symbol.for('cordis.is')]` 跨领域品牌判断。
  - `reflect.ts`：`ReflectService`、`Property`、`Impl`、`isSpecialProperty`（symbol/`prototype`/`then`/前导 `_`/规范 `parseInt` 整数键）、`enhanceError`、Proxy `handler`（`get`/`set`/`has`）、`provide`/`notify`/`accessor`/`mixin`（数组与重命名映射）/ `trace` / `bind`。
  - `events.ts`：`EventsService`、`isBailed`（`!== null && !== false && !== undefined`）、`EventOptions`、`Hook`、`_resolve`、`emit`/`bail`/`waterfall`（含重复 `next()` 抛错 `Error('next() called multiple times')`）/`serial`/`parallel`（含多拒绝汇入 `AggregateError`）/`on`/`once` 及构造内置 `internal/listener`、`internal/update`、`internal/config` 监听。
  - `logger.ts`：`LoggerLevel`（`ERROR`/`WARN`/`INFO`/`DEBUG`）、`Message`/`Exporter`/`LoggerOptions`、`Logger`（`code` 32-bit 哈希、`color`、`c16`/`c256`、`format` `%s/%d/%i/%f/%o/%O/%c/%C/%%`/未知占位符/行截断 10240/`Error` 首参、`_method` 与 `Error.cause` / `AggregateError` 分支）、`LoggerService`（`bufferSize=1000` 环形缓冲、`exporter`、`extend` 与祖先 `intercept['logger']` 合并）。
- 扩展 `tools/dsh/verify.py` 的 `check_source` 支持 `scc_peer_sources` 与 `scc_deferred_sources`（向后兼容全部既有单文件叶），并注册 `PLAN_SPECS["025"]` 与 `upstream/dsh.lock` `[leaves."025"]`。
- 保持 `001`～`024` 全部既有用例（含 `test_dsh_010`、`test_dsh_011`、`test_dsh_024`）零回归。

## 2. 架构方案

1. **无环共享内核 `vendor/cordis/src/runtime.at`**：仅导入 `cosmokit.index.*` 与 `utils.*`，集中维护 Cordis 核运行时全局状态表（Context 元数据与域映射、最小真实根 Fiber `uid=0` 含 `DisposableList`/`effect`/`provisions` 支撑、ReflectService 属性/Impl/Store/Mixin/Proxy 处理器、`EventsService` 事件钩子与分派模式、`LoggerService` 环形日志缓冲与拦截器合流），供 4 个门面与后续 `PLAN-026` 复用。
2. **忠实导出门面**：`context.at`、`reflect.at`、`events.at`、`logger.at` 按顺序薄包装并暴露全部上游公开符号与类型契约，彻底消除同包循环 `use`。
3. **Verify 契约与双端验证**：在 `tools/dsh/verify.py` 增加 SCC 多源核验（校验主叶与全部 `scc_peer_sources` 的 upstream blob、target SHA、map 文件及包导入策略，并在 `source_edges` 中同时采信 peer 与 `scc_deferred_sources` 的延迟出边），新增 `tools/dsh/probes/cordis-core.ts`、`tools/dsh/probes/cordis-core-types.ts`、`vendor/cordis/tests/core.spec.at` 与 `tests/test_dsh_025_cordis_core.py`。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe`）、Python 3.11+（`python -B`）与固定 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树仅用标准 `git worktree`，零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [执行路线](../../roadmaps/native-harness.md) · [PLAN-024 交付报告](../../reports/024-dsh-cordis-utils.md) · 冻结源码：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`：
- `vendor/cordis/src/context.ts`（137 行，blob `b7dcf44ff6003f5443fa6e117ebdc623ae13f8ec`）
- `vendor/cordis/src/reflect.ts`（439 行，blob `89123616a0cb99c8f97b312d76340f797cbe2d1f`）
- `vendor/cordis/src/events.ts`（374 行，blob `9e7b6a6633bd661309968cc7743754d16965f62c`）
- `vendor/cordis/src/logger.ts`（244 行，blob `0dc97c16b35351fa7e811515e7e28ab45144962`）

## 5. 详细设计

### 文件与接口

- 新增：`vendor/cordis/src/runtime.at`、`vendor/cordis/src/context.at`、`vendor/cordis/src/reflect.at`、`vendor/cordis/src/events.at`、`vendor/cordis/src/logger.at`、`vendor/cordis/tests/core.spec.at`、`upstream/maps/vendor/cordis/src/context.toml`、`upstream/maps/vendor/cordis/src/reflect.toml`、`upstream/maps/vendor/cordis/src/events.toml`、`upstream/maps/vendor/cordis/src/logger.toml`、`tools/dsh/probes/cordis-core.ts`、`tools/dsh/probes/cordis-core-types.ts`、`tests/test_dsh_025_cordis_core.py`。
- 更新：`tools/dsh/verify.py`、`upstream/dsh.lock`（新增 `[leaves."025"]`）、`docs/roadmaps/native-harness.md`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-025` 的 4 个源文件映射、共享运行时核与 `verify.py` SCC 多源门禁契约，并更新 `docs/roadmaps/native-harness.md` `PLAN-025` 状态为已完成。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 025 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 025 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_025_cordis_core.py
```

- V-01 `Context`：根上下文初始化清空 root `_disposables`、`extend(meta)` 阴影包装保持、`isolate(name, label)` 映射与作用域、`intercept` 合并与继承、`[Symbol.for('cordis.is')]` 与根级 `fiber` 哨兵属性。
- V-02 `Reflect`：`provide`（含异步/就绪更新通知与 `notify`）、`accessor`（读写/getter-only/setter-only）、`mixin`（数组与重命名映射及原型透传）、`isSpecialProperty` 边界键、`trace`/`bind`、`Proxy` handler `get`/`set`/`has` 与 `enhanceError`。
- V-03 `Events`：`isBailed` 对 `0`/`""`/`NaN`/`false`/`null`/`undefined` 区分、`_resolve` 含 `null`/symbol/非 `internal/*` `internal/dispatch`、5 种派发模式（`emit`/`bail`/`waterfall`/`serial`/`parallel`）、`waterfall` 重复 `next()` 抛错、`parallel` 多拒绝 `AggregateError`、`on`/`once` 注销返回值及内置 `internal/listener`/`internal/update`/`internal/config` 监听。
- V-04 `Logger`：`LoggerLevel`、`c16`/`c256`、`code` 32-bit 哈希、`format`（`%s/%d/%i/%f/%o/%O/%c/%C/%%`/未知占位符/额外参数/`10240` 行截断/`Error` 首参）、`_method`（`Error.cause` 双条记录 vs `AggregateError` 子错展开）、`bufferSize=1000`、`exporter` 与祖先 `intercept['logger']` 合并；以及 `tsc` 与跨包 Auto 正反例、4 项 `compare 025` 变异负控。
- V-05 回归：`010`、`024`、`025` 的 `check-source` 与 `compare`，以及 `tests/test_dsh_011_verify_contract.py`、`tests/test_dsh_024_cordis_utils.py`。

## 7. 验收标准

- AC-01 `vendor/cordis/src/{runtime,context,reflect,events,logger}.at` 零 `use.rs`、零 `extern "C"`，且全部 Cosmokit 导入经 `cosmokit.index.*` 点路径导入（`check-source 025` 通过）。
- AC-02 `compare 025` 双向 4 用例 8 步轨迹完全一致（`first_diff=None`, `engine="a2r"`, `legacy_dispatches=0`, `ALL_SPEC_PASS|4`）。
- AC-03 `test_dsh_025_cordis_core.py` 4 项单测与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、归档与 `--ff-only` 合入清理与落盘主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-025` worktree、编写 `docs/plans/025-dsh-cordis-core.md` 并更新路线状态
- [x] **T-02**: 实现 `vendor/cordis/src/runtime.at` 共享无环运行时核
- [x] **T-03**: 实现 `context.at`、`reflect.at`、`events.at`、`logger.at` 门面导出
- [x] **T-04**: 扩展 `tools/dsh/verify.py` SCC 校验、完善 `upstream/dsh.lock` / maps / 双端探针 / `core.spec.at` / `test_dsh_025_cordis_core.py`
- [x] **T-05**: 运行全套验证与 V-05 回归并提交 `plan-025-dev` 基线
- [x] **T-06**: 执行独立复审并产出 `docs/reviews/025-dsh-cordis-core.md`（`blocking_findings: 0`）
- [x] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验，并切回规划阶段进入 `PLAN-026`
