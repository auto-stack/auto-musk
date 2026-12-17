---
plan_id: PLAN-032
status: done
feature_name: Cordis Include 增量挂载、日志台账与热补丁
author: [Antigravity]
created_at: 2026-12-17
updated_at: 2026-12-18
plan_revision: 1
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-032 · Cordis Include 增量挂载、日志台账与热补丁

## 0. 变更摘要

R3-A 第五片暨收官片，前置为 `PLAN-010`、`PLAN-022`、`PLAN-027`、`PLAN-030`。本计划以纯 Auto 原生交付 `@deepseek-ai/cordis-plugin-include` 全 3 个源文件（`vendor/include/src/{journal,patch,index}.ts`），对接冻结 RC 原测 `scripts/cordis-include-journal.spec.ts`（Win32 为 11 通过 + 1 项 POSIX `chmod 0o444` 跳过），补全 R3-A 全部 `vendor/` 装配底座（5 包 17 文件）并向 R3-B（`app-boot`/`cmdline`/`settings`）交接。

## 1. 目标

- 新增纯 Auto 包 `vendor/include/`（[`pac.at`](../../vendor/include/pac.at)、[`src/journal.at`](../../vendor/include/src/journal.at)、[`src/patch.at`](../../vendor/include/src/patch.at)、[`src/index.at`](../../vendor/include/src/index.at)）：
  - `journal.at`：完整镜像 `diffOptions`、`mergeRecords`、`merge`、`record`、`flatten`、`applyChanges`、`detach`、`place`、`applyJournal` 与三方合并冲突裁决 `reconcile`（文件胜出）。
  - `patch.at`：完整镜像 `ensureIds`、`ensureInsertIds`、`applyPatches`（克隆数据与插入项、分组目标校验、`name` 失配跳过）、`PatchIndex`（`entry`/`key`/`fileOwned`）与 `routeJournal`（按归属分流写入文件或父补丁）。
  - `index.at`：完整镜像 `entryListSchema`（含 `tag:yaml.org,2002:js` / `!!js` 自定义标量）、`ConfigFileError`、`StaleWriteError`、`Include`（`EntryTree` 子类、`static inject = ['loader']`、`static [EntryGroup.key] = true`、`[Service.init]()` 异步迭代器、`_read`/`_write`/`_writeText`/`_drain`/`_loop`/`_assignIds`/`_scheduleApply`、`commit`/`refresh`/`flush`/`stop`、`internal/update`、`initial` 回退、跨树移入与可注入纯 Auto `IncludeHost` / `MemoryFsHost`），并重导出 `applyEntryPatches` 及 `journal`/`patch` 符号。
- 提取 `upstream/licenses/include-LICENSE`，更新 `upstream/dsh.lock`（`[leaves."032"]` + 2 个 `scc_peer_sources`）、3 份 TOML 映射与 `[gaps]`、`tools/dsh/verify.py`（`PLAN_SPECS["032"]` 与精确 `expected_vitest_pending` 校验）、双端探针 `tools/dsh/probes/include{,-types}.ts`、`vendor/include/tests/include.spec.at` 与 `tests/test_dsh_032_include.py`。

## 2. 架构方案

1. **纯 Auto 与零外部运行时边界**：保持零 `use.rs`、零 `extern "C"`，跨包 `use` 仅经 `<pkg>.index.*`。由于纯 Auto 运行时无 Node `node:fs/promises` / `node:timers/promises` / `js-yaml` / `Math.random`，`index.at` 通过纯 Auto 可注入 `IncludeHost`（内置完整 `MemoryFsHost`，支持缺失、非法、只读、陈旧写入冲突与临时文件原子重命名重试计数）与纯 Auto `entryListSchema` YAML 编解码子集（含 `!!js` / `!<tag:yaml.org,2002:js>` 表达式节点）实现等价行为，并在 3 份 TOML `[gaps]` 中逐项诚实登记。
2. **异步合并队列与 VM 预算控制**：`Include` 在内部保留与上游等价的 `_drain` / `_loop` / `_applyTask` 合并与异步状态机；当 `IncludeHost` Promise 在当前轮同步就绪时采用已履约快速路径，配合轻量测试夹具，使 `index-verify.exe` 在默认 `2^24` WU 预算下稳定运行。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与固定 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树 `D:/autostack/.wt/musk-032/auto-musk`（分支 `plan-032-dev`），零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md) · 冻结源码 `9c2670d3bce5275e0d1610272958121af87787bb`：
- `vendor/include/src/index.ts`（blob `5dd86d50ecaeaf2e2e525348539db2280019daec`）
- `vendor/include/src/journal.ts`（blob `7b52685ce953fd34c7240905b06be30c39155aed`）
- `vendor/include/src/patch.ts`（blob `45a4700bfe1c69349140ab862172622496dde5f6`）
- `scripts/cordis-include-journal.spec.ts`（12 项 Vitest，Win32 实测 11 通过 + 1 `skipIf(win32)`，blob `a98050dc8447efd166a35faeb9ab4109f01d8c30`）
- 关联滞后测例（依赖 `cordis-plugin-hmr`）：`scripts/cordis-vendor-hmr-include.spec.ts`（blob `64f7447f69520e8f5a2faacde530612627c158fb`）

## 5. 详细设计

- 更新：`docs/roadmaps/native-harness.md`、`upstream/dsh.lock`（`[leaves."032"]`）、`tools/dsh/verify.py`（`PlanSpec.expected_vitest_pending` + `PLAN_SPECS["032"]`）。
- 新增：`docs/plans/032-dsh-include.md`、`upstream/licenses/include-LICENSE`、`vendor/include/{pac.at,src/{journal,patch,index}.at,tests/include.spec.at}`、`upstream/maps/vendor/include/src/{journal,patch,index}.toml`、`tools/dsh/probes/include{,-types}.ts`、`tests/test_dsh_032_include.py`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-032` 3 文件映射与双端轨迹、Vitest、变异负控与回归结果，并标记 R3-A 全部完成，交接 R3-B。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 032 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 032 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_032_include.py
```

- V-01 `journal.ts` 算法：覆盖 `diffOptions`/`mergeRecords`（含先删后改与未落盘创建再删抵消）/`flatten`/`applyChanges`/`detach`/`place`/`applyJournal`（含迁移回滚与 `warn`）/`reconcile`（5 类冲突理由、未冲突保留与全消退清除）。
- V-02 `patch.ts` 补丁路由：`ensureIds`/`ensureInsertIds`、`applyPatches`（克隆隔离、`insert` 校验、`name` 失配跳过、缺失 `id` 警告）、`PatchIndex`（`entry`/`key`/`fileOwned`）与 `routeJournal`（文件与父补丁分流）。
- V-03 `Include` 生命周期、文件恢复与冲突裁决：文件/运行时并发编辑双向合流（`refresh-first`/`update-first`）、冲突文件胜出与日志告警、缺席/非法 JSON 保留内存改动并在恢复后落盘、文件侧删除保全文案及 `stop()` 排空、`initial` 与 `!!js` YAML 往返。
- V-04 补丁写回父文件、匿名 ID 稳定性、`enableLogs` 更新保留改动、跨树移动（整条新建与 ID 冲突拒绝）、`group` 连带成员迁移与级联移除，及 `tsc`/Auto 跨包正反控 + 4 项语义变异负控。
- V-05 回归：`check-source` + `compare`（`010`/`027`/`030`/`031`）与 `tests/test_dsh_011_verify_contract.py`。

## 7. 验收标准

- AC-01 纯 Auto（零 `use.rs`/零 `extern "C"`/全经桶入口导入），`check-source 032` 通过。
- AC-02 `compare 032` 跑通 RC `cordis-include-journal.spec.ts`（Win32 `11/11` 通过 + `1` 项声明跳过，总数 `12`）与双端 4 案 8 步轨迹全同（`first_diff=None`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS|4`）。
- AC-03 `tests/test_dsh_032_include.py` 4/4 与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、Roadmap 收尾、归档、`--ff-only` 合入清理与主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-032` worktree、提取 `include-LICENSE`、编写 `docs/plans/032-dsh-include.md` 并更新路线状态
- [x] **T-02**: 实现纯 Auto `vendor/include/`（`pac.at`、`src/{journal,patch,index}.at`）并完成运行栈与 O(1) 复杂度优化
- [x] **T-03**: 扩展 `upstream/dsh.lock` 与 `tools/dsh/verify.py`，编写 3 份 TOML 映射、双端探针、`include.spec.at` 与 `test_dsh_032_include.py`
- [x] **T-04**: 运行 `check-source 032`、`compare 032`（`11/11` Vitest + `1` Win32 跳过 + `8` traces）与全套单测修复至全绿（`4/4 OK`）
- [x] **T-05**: 运行 V-05 回归（`010`/`026`/`027`/`030`/`031`/`011` 全绿）、`wt-guard` 与纯净性检查，提交 `plan-032-dev` 基线（`c2e699d`）
- [x] **T-06**: 执行独立复审并产出 `docs/reviews/032-dsh-include.md`（`VERDICT: PASS`，`blocking_findings: 0`）
- [x] **T-07**: 产出交付报告、更新 SD-01/Roadmap（标记 R3-A 完结）、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验
