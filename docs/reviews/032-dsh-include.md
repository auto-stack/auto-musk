---
plan: PLAN-032
plan_id: PLAN-032
plan_revision: 1
stage: review
task_id: T-06
commit: c2e699d968c1aa12630f8085e071b1a15dae6dcf
reviewed_commit: c2e699d968c1aa12630f8085e071b1a15dae6dcf
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 3
reviewer: Independent Reviewer
reviewed_at: 2026-12-18
---

# PLAN-032 独立复审报告 · Cordis Include 增量挂载、日志台账与热补丁

> **复审结论**：**`outcome: pass`**（首轮即通过于提交 `c2e699d968c1aa12630f8085e071b1a15dae6dcf`，`blocking_findings: 0`，`non_blocking_findings: 3`）。

- **Plan**：[032-dsh-include.md](../plans/archived/032-dsh-include.md)
- **Worktree**：`D:/autostack/.wt/musk-032/auto-musk`（分支 `plan-032-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`：`vendor/include/src/journal.ts` blob `7b52685ce953fd34c7240905b06be30c39155aed`、`vendor/include/src/patch.ts` blob `45a4700bfe1c69349140ab862172622496dde5f6`、`vendor/include/src/index.ts` blob `5dd86d50ecaeaf2e2e525348539db2280019daec`、上游 Vitest `scripts/cordis-include-journal.spec.ts` blob `a98050dc8447efd166a35faeb9ab4109f01d8c30`）

---

## 1. 审核要点与上游逐行核对

1. **`vendor/include/pac.at` 与 `src/{journal,patch,index}.at`**：
   - `journal.at`：`diff_options`、`merge_records`、`merge`、`record`、`flatten`、`apply_changes`、`detach`、`place`、`apply_journal`（含缺失父组回滚与 `warn`）及三方合并冲突裁决 `reconcile`（文件胜出、5 类冲突理由、`created=false` 重置、空台账清理）与上游 `journal.ts` 完全等价。
   - `patch.at`：`ensure_ids`、`ensure_insert_ids`、`apply_patches`（深克隆隔离、根与分组 `insert` 目标校验、`name` 失配跳过、缺 `id` 告警）、`PatchIndex`（`entry`/`key`/`file_owned`）及 `route_journal`（按归属路由到文件 `data` 或父 `patches`）与上游 `patch.ts` 完全等价；固定种子 31 位 LCG（`next_hex8`/`reset_id_seed`）已如实登记于 `patch.toml` `[gaps]`。
   - `index.at`：`entry_list_schema` + `yaml_dump_entry_list` / `yaml_load_entry_list`（含 `!!js` / `!<tag:yaml.org,2002:js>` `__jsExpr` 节点）、`json_stringify_pretty`、`ConfigFileError`（`read`/`parse`/`validate` + `cause`）、`StaleWriteError`、`Include`（`EntryTree` 子类、`static inject = ['loader']`、`static [EntryGroup.key] = true`、`[Service.init]()` 异步迭代器、`_read`/`_write`/`_writeText`（`RENAME_RETRIES=10`/`RENAME_BACKOFF=20`）、`_drain`/`_loop`/`_assignIds`/`_scheduleApply`、`commit`/`refresh`/`flush`/`stop`、`internal/update`、`initial` 回退）与可注入 `IncludeHost` / `MemoryFsHost`（`ENOENT`/只读 `EACCES`/瞬态重命名重试/StaleWrite 并发竞争）与上游 `index.ts` 完全对齐。
2. **共享运行时栈帧与 O(1) 语义等价改造（`cosmokit` / `cordis` / `loader`）**：
   - `vendor/cosmokit/src/misc.at`：移除 `slot_key()` 字符串分配改为整数槽键、`find_own_entry_slot` 内联及 `JsVal.get_str` 非访问器直读快路径（回退 `get_prop`）。
   - `vendor/cordis/src/utils.at` 与 `runtime.at`：`_fn_handlers`/`_custom_proxy_handlers`/`_runtime_fibers`/`_fiber_disposables` 经 `remove(idx)` + 原位 `insert(idx, ...)` 保持 O(1) 索引与重入不变式，补齐 `_proxy_pos_map`/`_proxy_neg_map`/`_callable_idx_by_uid`/`_ctx_id_by_wk` 稠密缓存与 `find_rt_fibers_idx`/`find_fiber_disp_idx` O(1) 快路径。
   - `vendor/loader/src/config_runtime.at`：拆分 `dispatch_loader_callable` 大分支为独立辅助函数控制调试帧大小，并在 `ldr_op_iso_patch_ctx` Step 4 使用 `promise_then(promise_resolve(undefined), next_fn, ...)` 微任务展开嵌套 `Group/Entry` 原生调用栈深度至 O(1)。
3. **验证清单与契约**：
   - `upstream/dsh.lock`（`[leaves."032"]` + 2 条 `scc_peer_sources`）、`upstream/licenses/include-LICENSE`、3 份 TOML 映射与 `[gaps]`、`tools/dsh/verify.py`（`PlanSpec.expected_vitest_pending` 严格校验与 `PLAN_SPECS["032"]`）、双端探针 `tools/dsh/probes/include{,-types}.ts`、`vendor/include/tests/include.spec.at` 与 `tests/test_dsh_032_include.py` 全部齐全且边界诚实。

---

## 2. 纯 Auto、桶边界与独立复验输出

1. **禁止项扫描**：`vendor/include/`、`vendor/cosmokit/src/`、`vendor/cordis/src/`、`vendor/loader/src/` 与 `tools/dsh/verify.py` 中 `use.rs` / `extern "C"` / `A2X_RT_BUDGET` / `RUST_MIN_STACK` / `/STACK:` 均为 **0 匹配**。
2. **跨包桶边界**：全部跨包 `use` 仅经 `cosmokit.index.*`、`schemastery.index.*`、`cordis.index.*`、`loader.index.*`。
3. **`wt-guard`**：`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-032/auto-musk` 输出 `clean`。
4. **独立复审机在 `c2e699d` 实测（默认 1 MB Windows 栈与默认 `2^24` WU 预算）**：
   - `python -B tools/dsh/verify.py check-source 032 --repo D:/github/deepseek-harness` -> `PASS`（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=19`）
   - `python -B tools/dsh/verify.py compare 032 --repo D:/github/deepseek-harness` -> `PASS`（`vitest=11/11`, `vitest_total_count=12`, `vitest_pending_count=1` on Win32, `exits.type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`, `a2r_dispatches=1`, `bin_sha256=06c2955ad15d1a9f`）
   - `python -B -m unittest tests.test_dsh_032_include.Plan032IncludeTest.test_01_check_source_and_purity tests.test_dsh_032_include.Plan032IncludeTest.test_04_typeprobe_and_cross_pkg_controls -v` -> `Ran 2 tests in 122.137s — OK`
   - V-05 回归 `python -B tools/dsh/verify.py compare 030 --repo D:/github/deepseek-harness` -> `PASS`（`vitest=5/5`, `auto_cases=4`, `traces=8`, `bin_sha256=708f0e10bbfb0d61`）

---

## 3. 遗留非阻塞项（`3`）

1. **`enableLogs` 显式 `null` 处理**（`vendor/include/src/index.at:2053`）：当前检查 `cfg_el.tag() != JS_UNDEFINED`，显式传入 `null` 时按 `false` 处理而非像上游 `index.ts:104` 的 `??` 回退到父树 `enableLogs`。
2. **微任务队列启动延迟**（`vendor/include/src/index.at:1786,1928`）：`_scheduleApply` 与 `_drain` 均经 `promise_then(promise_resolve(undefined), ...)` 延后一拍进入，以配合同步 `MemoryFsHost` 合并同轮 `refresh`+`update` 批处理并防深栈重入。
3. **计划前置元数据（于 T-07 关闭）**：基线提交 `c2e699d` 中 `docs/plans/032-dsh-include.md` 状态尚未标为 `done`（本收尾阶段完成更新与归档）。
