---
plan: PLAN-038
plan_id: PLAN-038
plan_revision: 1
stage: review
task_id: T-06
commit: 29b69c98f3f1d5e7c13293a7c635ef92a87ce7f4
reviewed_commit: 29b69c98f3f1d5e7c13293a7c635ef92a87ce7f4
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 2
reviewer: Independent Reviewer (f9bbe014-df48-49e9-aef2-185c1216d9f4)
reviewed_at: 2026-12-18
---

# PLAN-038 独立复审报告 · App-Boot 底座叶子模块（`@deepseek-ai/dsh-app-boot` 上游 4 份无环源文件）

> **复审结论**：**`outcome: pass`**（首轮即通过于提交 `29b69c98f3f1d5e7c13293a7c635ef92a87ce7f4`，`blocking_findings: 0`，`non_blocking_findings: 2`）。

- **Plan**：[038-dsh-app-boot-foundation.md](../plans/archived/038-dsh-app-boot-foundation.md)
- **Worktree**：`D:/autostack/.wt/musk-038/auto-musk`（分支 `plan-038-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`packages/boot/app-boot/package.json`（blob `0904a5ad462343d00c6799fbe665d0981a3acb50`，version `0.2.2-rc.5`）、4 份无环源码文件（397 行 TS）与 4 份 Vitest 原测（`17 + 87 + 27 + 9 = 140/140` passed）。

---

## 1. 审核要点与上游逐行核对

1. **`packages/boot/app-boot/`（`pac.at` 与 4 份 `src/*.at`）**：
   - `bundle_platform.at`（对标 `bundle-platform.ts` blob `216b1db29e133db1c9716b90119367b2b454146c`）：11 个 Node 平台名 + `wsl` 非空清单校验、`UnsupportedBundlePlatformError`（`name`/`message` 对齐冻结 RC5 构造签名）、`is_wsl({ ...facts, platform })` 放行回退全部对齐。
   - `plugin_compatibility.at`（对标 `plugin-compatibility.ts` blob `2e4ca5736a775aceadb0a2a10140af61f94ed2ac`）：`has_own` 严格自有属性检查、`engines.dsh` 单决且不重写 `workspace:*`、`peerDependencies` 对 `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` 重写 `workspace:^`/`~`/`*` 并对全部键先做字符串检查、内建纯 Auto SemVer 2.0 解析与 `{ includePrerelease: true }` 范围求值、精确 `name@version` + `runtimeVersion` 豁免、`plugin_compatibility_warning` 文本及 `"0.2.2-rc.5"` 默认运行时版本完整一致。
   - `profile_compatibility.at`（对标 `profile-compatibility.ts` blob `e0cf107f62649f3976954299285d022c2223c10a`）：npm `PACKAGE_NAME` 正则等价判定、规范精确 SemVer 检查（`is_exact_plugin_version`）、`ENOENT`/坏 JSON/非对象/非法记录容错读与 `rewritable` 标记、`accept_risk` 与当前运行时校验、历史运行时撤销、`with_file_lock` + `write_file_atomic`（`mode: 384`，`0o600`）与 `rewritable: false` 拒写全部一致。
   - `startup_diagnostics.at`（对标 `startup-diagnostics.ts` blob `c9fe7299351d7ac998bb8326643d911e5641dc12`）：`entry.disabled` 抛错保护、`pluginPackages.packageOf` 容错、`'pending'` fiber 缺失服务采集、非 `'active'` 前置稳定分组、256 插件与 256 服务上限及 `omittedPlugins`/`omittedServices`、以及基于 `fiber.ctx[sym_isolate()][service]` 与 `ctx.reflect.store` 自有符号键的 `same-scope` / `other-scope` 归因全部对齐。
2. **验证驱动、锁文件与映射**：
   - `tools/dsh/verify.py` `PLAN_SPECS["038"]`（140 Vitest，`0` pending，`140` total；`--experimental-transform-types`；4 案 8 步双端轨迹）；`upstream/dsh.lock` 注册 `[leaves."038"]` + 3 条 `scc_peer_sources`；4 份 TOML 映射、`tools/dsh/probes/app-boot-foundation{,-types}.ts`、`packages/boot/app-boot/tests/app_boot_foundation.spec.at` 与 `tests/test_dsh_038_app_boot_foundation.py` 一致。

---

## 2. 纯 Auto、桶边界与独立复验输出

1. **禁止项扫描**：`rg -n "extern|use\.rs" packages/boot/app-boot` 返回 **0 匹配**。
2. **`wt-guard`**：`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-038/auto-musk` 输出 `clean`。
3. **独立复审员在 `29b69c98f3f1d5e7c13293a7c635ef92a87ce7f4` 实测**：
   - `python -B tools/dsh/verify.py check-source 038 --repo D:/github/deepseek-harness` -> `PASS`（`plan=038 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=17`）
   - `python -B tools/dsh/verify.py compare 038 --repo D:/github/deepseek-harness` -> `PASS`（`vitest=140/140`, `auto_cases=4`, `traces=8`, `bin_sha256=c16e4de1a0cd1e34`, `first_diff=null`）
   - `python -B -m unittest tests/test_dsh_038_app_boot_foundation.py -v` -> `Ran 4 tests in 988.889s — OK`
   - `git status -s` clean（`plan-038-dev`）。

---

## 3. 非阻塞观察项（`2`）

1. **`[NB-01]` SemVer 组件字符串长度上限（`plugin_compatibility.at` `sv_valid_nonneg_int_token`）**：按字符长度 `<= 16` 防溢出而非精确校验 `<= 9007199254740991`，对真实 SemVer 版本号无影响。
2. **`[NB-02]` TOML `[gaps]` 纯 Auto 边界登记**：`plugin-compatibility.toml`（`embedded_runtime_package_json`、`pure_auto_semver`）与 `profile-compatibility.toml`（`virtual_fs_reuse`）已准确记录纯 Auto 默认读取/注入钩子与内存锁宿主的边界，无遗漏。
