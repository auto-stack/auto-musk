---
plan_id: PLAN-027
status: archived
feature_name: Cordis Service 基类、包桶入口与 R2-C 跨包签收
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

# PLAN-027 · Cordis Service 基类、包桶入口与 R2-C 跨包签收

## 0. 变更摘要

R2-C 第四片（亦是 `R2` 收官计划），前置为 `PLAN-026`（`vendor/cordis/src/fiber.ts` / `registry.ts` 已复审并合入 `main` `d48f9ee`）。本计划以纯 Auto 原生完成 `vendor/cordis/src/service.ts`（115 行，`Service` 基类、7 项静态符号、`[symbols.filter]` / `[symbols.extend]` / `[symbols.resolveConfig]` / `[Symbol.hasInstance]` 与 `createCallable` 可调用服务支路）与 `vendor/cordis/src/index.ts`（16 行，纯 `pub use` 包桶重导出 `context` / `events` / `fiber` / `logger` / `registry` / `service` / `utils` 全 28 项运行时导出及伴随类型/辅助绑定，含 `runtime.at` 类插件构造函数原型修复），扩展 `tools/dsh/verify.py` 泛化 `verify_barrel_reexports` 与注册 `PLAN_SPECS["027"]`、更新 `upstream/dsh.lock` `[leaves."027"]`、落地映射 / 双端探针 / Spec / 单测与变异负控，正式完成 `R2-C` 全 9 文件（`vendor/cordis/src/`）与 `R2` 里程碑签收。

## 1. 目标

- 全部新增 Auto 代码留在 `vendor/cordis/src/`（新增 `service.at` 与 `index.at`，仅在 `runtime.at` `fiber_execute_runner` 补齐 `is_constructor(cb)` 的 `cb.prototype` 实例原型继承），零 `use.rs`、零 `extern "C"`，全部 Cosmokit 导入严格经 `cosmokit.index.*` 桶路径；`index.at` 为纯 `pub use` 桶模块（零局部 `pub fn`/`pub type`/`pub const`/`pub spec`/`pub enum`）。
- 逐符号等价实现 `Service`：
  - 静态符号：`Service.init` / `check` / `config` / `invoke` / `extend` / `tracker` / `resolve_config`（对齐 `symbols.ts`）
  - 构造与可调用服务：`static provide` 回退、存在 `[symbols.invoke]` 时 `join_prototype(Object.getPrototypeOf(this), Function.prototype)` + `create_callable`、`ctx`/`name` 赋值、`define_property(self, symbols.tracker, tracker)` 与 `ctx.reflect.provide(name, self, this[symbols.check])`
  - 原型方法：`[symbols.filter]`（比较 `ctx[symbols.isolate][this.name] === this.ctx[symbols.isolate][this.name]`）、`[symbols.extend]`（可调用/普通原型派生 + `Object.assign`）、`[symbols.resolveConfig]`（沿 `this.ctx[Context.intercept]` 原型链前插 `hasOwn` 条目、合并 `base`/`head`、优先 `Config.merge` 否则 `Object.assign({}, ...configs)`）及 `Service[Symbol.hasInstance]`（沿 `prototype.constructor` 与 `Object.getPrototypeOf` 解包代理构造链）。
- 扩展 `tools/dsh/verify.py` 泛化 `verify_barrel_reexports`（消除 `vendor/cosmokit/src` 硬编码、兼容 `scc_peer_sources` 与 `pub use` 门面模块）并注册 `PLAN_SPECS["027"]`；扩展 `upstream/dsh.lock`（`[leaves."027"]`）；落地 `service.toml`、`index.toml`、`cordis-service-index{,-types}.ts`、`service_index.spec.at` 与 `tests/test_dsh_027_cordis_service_index.py`。
- 通过 `check-source 027`、`compare 027`（4 案 8 步双端轨迹全同）、`test_dsh_027_cordis_service_index.py`（含 4 项变异负控）与 `010`/`011`/`024`/`025`/`026` 全套回归，完成独立复审、报告、SD-01 与归档合入。

## 2. 架构方案

1. **纯 Auto `Service` 基类与多态类构造支持**：在 `vendor/cordis/src/service.at` 以 `Service`、`ServiceCallable` 与 `List<JsVal>` 单例容器实现 `Service` 构造器、`prototype_js`、`has_instance` 及 `define_subclass`，并在 `runtime.at` 让 `is_constructor(cb)` 按 `cb.prototype` 创建实例对象，确保 `ctx.plugin(SubService, cfg)` 完整继承 `[symbols.invoke]` / `[symbols.check]` / `[symbols.filter]` / `[symbols.extend]` / `[symbols.resolveConfig]` / `[symbols.init]`。
2. **纯 `pub use` 包桶入口（`index.at`）**：严格按 `vendor/cordis/src/index.ts`（不重导出 `reflect.ts`）通过 `pub use` 汇总 7 个子模块的全量运行时与伴随导出，跨包消费者只需导入 `cordis.index.*`。
3. **泛化桶验证与双端签收**：泛化 `verify_barrel_reexports` 后同时服务 `PLAN-010` 与 `PLAN-027`，以 `check-source 027`、`compare 027`、跨包正反例与 4 项变异负控完成 R2-C 闭环。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe`）、Python 3.11+（`python -B`）与固定 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树仅用标准 `git worktree`，零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [执行路线](../../roadmaps/native-harness.md) · [PLAN-026 交付报告](../../reports/026-dsh-cordis-lifecycle.md) · 冻结源码：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`：
- `vendor/cordis/src/service.ts`（115 行，blob `dc5742f8c22d338e6aee874b5bca51b3e3031165`）
- `vendor/cordis/src/index.ts`（16 行，blob `5c27008b44d50b8319ab3828ba02bd94adc5aa16`）

## 5. 详细设计

### 文件与接口

- 更新：`vendor/cordis/src/runtime.at`、`tools/dsh/verify.py`、`upstream/dsh.lock`（新增 `[leaves."027"]`）、`docs/roadmaps/native-harness.md`。
- 新增：`vendor/cordis/src/service.at`、`vendor/cordis/src/index.at`、`vendor/cordis/tests/service_index.spec.at`、`upstream/maps/vendor/cordis/src/service.toml`、`upstream/maps/vendor/cordis/src/index.toml`、`tools/dsh/probes/cordis-service-index.ts`、`tools/dsh/probes/cordis-service-index-types.ts`、`tests/test_dsh_027_cordis_service_index.py`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-027` 的 `service.ts`/`index.ts` 映射、`verify_barrel_reexports` 泛化与 `R2-C`（`vendor/cordis/src/` 全 9 文件）收官结论，并更新 `docs/roadmaps/native-harness.md` `PLAN-027` 状态为已完成。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 027 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 027 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_027_cordis_service_index.py
```

- V-01 `Service` 基础注册、静态 `provide` 回退、`check` 谓词、`[symbols.tracker]` 与 `ctx.plugin(SubService, cfg)` 生命周期及退出自动注销。
- V-02 可调用服务（`[symbols.invoke]`、`join_prototype(..., Function.prototype)`）、`[symbols.extend]` 派生（普通与可调用）及 `[symbols.filter]` 跨隔离过滤。
- V-03 `[symbols.resolveConfig]` 拦截链逆序合并（含 `base`/`head` 与自定义 `Config.merge`）及 `Service[Symbol.hasInstance]` 含代理构造链解包与伪值保护。
- V-04 包桶完整重导出（不暴露 `reflect`）与跨包仅通过 `cordis.index.*` 消费端到端流、TS `tsc` / Auto 跨包正反例、4 项变异负控。
- V-05 回归：`010`、`024`、`025`、`026`、`027` 的 `check-source` 与 `compare`，以及 `tests/test_dsh_011_verify_contract.py`。

## 7. 验收标准

- AC-01 `vendor/cordis/src/{service,index,runtime}.at` 零 `use.rs`、零 `extern "C"`，全部 Cosmokit 导入经 `cosmokit.index.*`，`index.at` 为纯 `pub use` 桶且通过 `check-source 027`。
- AC-02 `compare 027` 通过，双端 4 案 8 步轨迹完全一致（`first_diff=None`, `engine="a2r"`, `legacy_dispatches=0`, `ALL_SPEC_PASS|4`）。
- AC-03 `test_dsh_027_cordis_service_index.py` 4 项单测与 V-05 回归（含 `010`/`011`）全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、归档与 `--ff-only` 合入清理及主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-027` worktree、编写 `docs/plans/027-dsh-cordis-service-index.md` 并更新路线状态
- [x] **T-02**: 实现 `vendor/cordis/src/service.at` 并在 `runtime.at` 补齐类插件构造原型继承
- [x] **T-03**: 创建纯 `pub use` 包桶 `vendor/cordis/src/index.at`
- [x] **T-04**: 泛化 `verify_barrel_reexports`、注册 `PLAN_SPECS["027"]` / `[leaves."027"]`、创建映射 / 双端探针 / `service_index.spec.at` / `test_dsh_027_cordis_service_index.py`
- [x] **T-05**: 运行全套验证与 V-05 回归（含 `010`、`011`）并提交 `plan-027-dev` 基线
- [x] **T-06**: 执行独立复审并产出 `docs/reviews/027-dsh-cordis-service-index.md`（`blocking_findings: 0`）
- [x] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验

## 9. 验证实测记录（T-05）

- `python -B tools/dsh/verify.py check-source 027 --repo D:/github/deepseek-harness`: PASS (`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=37`)
- `python -B tools/dsh/verify.py compare 027 --repo D:/github/deepseek-harness`: PASS (`auto_cases=4 traces=8 bin_sha256=421003f302a9e5fb`)
- `python -B -m unittest -v tests/test_dsh_027_cordis_service_index.py`: `Ran 4 tests in 435.805s OK`（含 `check-source` 3 项负控、`tsc`/Auto `cordis.index.*` 跨包正反例、4 项变异负控）
- V-05 回归：`check-source`（`010`/`024`/`025`/`026`/`027`）全 PASS；`compare`（`010` 4 traces / `024` 8 traces / `025` 8 traces / `026` 12/12 Vitest + 8 traces / `027` 8 traces）全 PASS；`tests/test_dsh_011_verify_contract.py`（4/4 OK in 84.957s）
- 纯净性：`vendor/cordis/src/*.at` 零 `use.rs` / `extern "C"`，全部 Cosmokit 导入经 `cosmokit.index.*`，`index.at` 仅含 `pub use`，`wt-guard.ps1` `clean`。
