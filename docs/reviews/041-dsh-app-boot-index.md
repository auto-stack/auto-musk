---
plan: PLAN-041
plan_id: PLAN-041
plan_revision: 1
stage: review
task_id: T-06
commit: 3031758d2dda2285a5d852cddf7dc21949890ce7
reviewed_commit: 3031758d2dda2285a5d852cddf7dc21949890ce7
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 1
reviewer: Independent Reviewer (21893bb6-b4c9-4b8e-be87-7519246c26c9)
reviewed_at: 2026-12-18
---

# PLAN-041 独立复审报告 · R3-B App-Boot 入口与 Profile 全套闭环（`profile*`, `config-schema/{collect,index}`, `service`, `index`）

> **复审结论**：**`outcome: pass`**（首轮复审于 `d1ebb0b3791b6b4e8a7887c2dc44399d0f20c1d6` 检出 1 项阻塞缺陷 `HostResolvedRootInclude.import` 分发与 `super_imp` 捕获；经 `3031758d2dda2285a5d852cddf7dc21949890ce7` 修复并补齐双端 `bareModuleBaseUrl` 用例后，次轮独立复审通过：**`blocking_findings: 0`**，**`non_blocking_findings: 1`**）。

- **Plan**：[041-dsh-app-boot-index.md](../plans/archived/041-dsh-app-boot-index.md)
- **Worktree**：`D:/autostack/.wt/musk-041/auto-musk`（分支 `plan-041-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-app-boot` 收官 8 份源文件（含 `service.ts`、`profile.ts`、`index.ts` 运行期环，全部收敛于 PLAN-041，`scc_deferred_sources = []`）及对应 10 份 Vitest 规格（`250/250` 全通过、`0` 跳过）。

---

## 1. 复审核查要点

1. **Git 基线与工作树洁净**：
   - 首轮提交 `d1ebb0b3791b6b4e8a7887c2dc44399d0f20c1d6`、复审修复提交 `3031758d2dda2285a5d852cddf7dc21949890ce7`，`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-041/auto-musk` 输出 `clean`。
   - `upstream/dsh.lock`（`[leaves."041"]` + 7 条 `scc_peer_sources` + `scc_shared_targets = ["packages/boot/app-boot/src/patch_files.at"]`、`scc_deferred_sources = []`）与 8 份 TOML 映射（合计 `63` 符号、`rust_ffi = false`）一致。
2. **首轮阻塞缺陷及修复验证（已闭环）**：
   - **Blocking Finding #1**：首轮 `make_host_resolved_include_ctor` 将 `import` 挂在子类原型并读取 `Include.prototype.import`，而 `vendor/loader/src/config_runtime.at` 将 `import` 设在实例自有属性且 `entry_init_inner` 直接调用 `tree_import_impl`，`vendor/include/src/index.at` 又将原型覆写为 `Include.prototype`。
   - **修复方案**：[`vendor/loader/src/config_runtime.at`](../../vendor/loader/src/config_runtime.at) `entry_init_inner` 改经 `proxy_get(tree_js, "import", tree_js)` 动态分发（不可调用时回退 `tree_import_impl`）；[`packages/boot/app-boot/src/index.at`](../../packages/boot/app-boot/src/index.at) `HostIncCtorFwd` 从构造结果读取自有 `t_import` 作为 `super_imp`、恢复 `HostResolvedRootInclude.prototype` 并覆盖实例 `import`；Case 4 Step 1 双端新增 `bareModuleBaseUrl` 装载裸包 `@test/host-bare-plug` 与相对 `../good-plugin.mjs`（`bareEntriesCount = 3, bareActiveCount = 2, barePlugLoaded = true`）。
3. **其余非阻塞项收口**：
   - `index.at` 补齐 `ProfileCompatibility`、`make_profile_runtime_resolution`、`is_profile_runtime_resolution` 桶重导出；`loader_await_settled` 改用 `ctx_get_service(ctx_js, "loader")`；`boot()` 日志 exporter 通过 `{ _root_id, ctx: diag_js }` 绑定至 `diagnostics.fiber` 并移除未使用全局变量 `_host_include_*`。
   - `profile_context.at` `read_profile_patches` 对含缺失 `patches` 字段的对象层回退 `load_optional_patches`；`profile_resolution_service.at` 为 `refresh_then` 异步分支补齐 `pendingSelf`/`slot` 状态接续。
4. **纯 Auto 与桶纯净**：
   - `packages/boot/app-boot/` 与 `vendor/loader/` 下均零 `.rs`、`use.rs` 与 `extern "C"`；跨包 `use` 严格通过 `<dep>.index.*`；`compare 041` 证明 `proof.engine = "a2r"`、`legacy_dispatches = 0`。

---

## 2. 复审实测结果（于最终修复提交 `3031758` 基线）

- `python -B tools/dsh/verify.py check-source 041 --repo D:/github/deepseek-harness`：PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=63`）。
- `python -B tools/dsh/verify.py compare 041 --repo D:/github/deepseek-harness`：PASS（`vitest=250/250`, `vitest_pending=0`, `type_probe` exit 0, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=b60f7e0f99431663`）。
- `python -B -m unittest tests/test_dsh_041_app_boot_index.py -v`：`Ran 4 tests in 863.121s — OK`（含 3 项 `check-source` 负控、4 项语义变异与正反 `tsc` 探针）。
- Loader 与 V-05 全量回归：`compare` 覆盖 `029`、`030`（`5/5`）、`031`（`7/7`）、`032`（`11/11`）、`038`（`140/140`）、`039`（`117/117`）、`040`（`363/363`）及 `tests/test_dsh_011_verify_contract.py`（`Ran 4 tests in 145.727s — OK`）全部通过。

---

## 3. 非阻塞记录（`non_blocking_findings: 1`）

1. `index.at:2025-2036`：`install_fail_loud` 采用纯 Auto `err_str_of(err)`（`name: message`）格式化未捕获/拒绝错误，并同步执行 `release()` 后退出，未经原生 FFI 模拟 `node:util.inspect(..., { depth: 4, maxArrayLength: 50 })` 属性展开与 `2000ms` 定时器竞速（属无额外 FFI 边界下的可接受纯 Auto 实现）。
