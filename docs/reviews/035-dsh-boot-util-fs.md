---
plan: PLAN-035
plan_id: PLAN-035
plan_revision: 1
stage: review
task_id: T-06
commit: 67b60d1b3abf186b842782d9444c1830a9caad1d
reviewed_commit: 67b60d1b3abf186b842782d9444c1830a9caad1d
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 4
reviewer: Independent Reviewer
reviewed_at: 2026-12-18
---

# PLAN-035 独立复审报告 · 启动前置宿主文件系统工具包（Home-Paths / Atomic-Write）

> **复审结论**：**`outcome: pass`**（首轮即通过于提交 `67b60d1b3abf186b842782d9444c1830a9caad1d`，`blocking_findings: 0`，`non_blocking_findings: 4`）。

- **Plan**：[035-dsh-boot-util-fs.md](../plans/archived/035-dsh-boot-util-fs.md)
- **Worktree**：`D:/autostack/.wt/musk-035/auto-musk`（分支 `plan-035-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `packages/util/home-paths/src/index.ts`（blob `c9787be24a38414808aebe23a05b4b6e560f8f96`；原测 `home-paths.spec.ts` 17 项，blob `1cbc3b3ad91f5a966c392199ea87571c0ccc9c1f`）
  - `packages/util/atomic-write/src/index.ts`（blob `60e2c67b8cc31f591f76bf0f8781bb7f6ef2cbdc`；原测 `atomic-write.spec.ts` 36 项，blob `13cfd18a7ded5f8f6d8aeedd8f93670e55b7561a`）

---

## 1. 审核要点与上游逐行核对

1. **`packages/util/home-paths`（`pac.at`、`src/index.at`）**：
   - 全 18 项符号逐一对应：6 项常量（`DSH_HOME_DIR_NAME`、`DEFAULT_DSH_HOME_DISPLAY`、`DSH_HOME_ENV`、`AGENTS_HOME_DIR_NAME`、`DEFAULT_AGENTS_HOME_DISPLAY`、`AGENTS_HOME_ENV`）与 12 项函数（`canonicalize_watch_path`、`default_dsh_home`、`default_agents_home`、`expand_home_path`、`resolve_root`、`root_display`、`resolve_dsh_home`、`resolve_agents_home`、`dsh_home_path`、`dsh_cache_path`、`dsh_home_display`、`agents_home_display`）。
   - `configured` > 环境变量（空串/空白视为未设）> 默认家目录优先级、`dshCachePath` 字符串/对象双形式重载、`canonicalizeWatchPath` 逐级回溯缺失后缀及非目录祖先 `ENOTDIR` 拒绝对齐原义；`HomePathsMemoryFs` 与 Win32/POSIX 路径辅助记录于 `[gaps]`。
2. **`packages/util/atomic-write`（`pac.at`、`src/index.at`）**：
   - 全 16 项符号逐一对应：6 项常量、`WriteFileAtomicOptions`、`FileLockOptions`、`is_transient_windows_rename_error`、`rename_atomic_temp`、`write_file_atomic`、`is_lock_contention`、`holder_exited`、`read_lock_record`、`take_over_exited_lock`、`with_file_lock`。
   - 纯 Auto FIPS 180-4 `sha256_hex` 采用 `u16 [hi, lo]` 双半字算术避免 `i32` 溢出，已对照标准向量 `"abc"` 与 Node `node:crypto` 生成 `"2000000000\n"` 16 字符 `.takeover-*` claim 后缀完全一致；`parse_pos_int32_bounded` 安全拦截 `0`、非纯数字/缺 `\n`、超 `2147483647` 记录；`AtomicWriteMemoryHost`、虚拟时钟/定时队列与 `AbortController`/`AbortSignal` 记录于 `[gaps]`。
3. **验证驱动、锁文件与映射**：
   - `tools/dsh/verify.py` 新增 `PlanSpec.vitest_exclude_names`（与 `vitest_name_pattern` 互斥，并严格校验每条被排除名称确为 Vitest JSON 报告中的 skipped/pending 断言），`PLAN_SPECS["035"]` 在 Win32 下预期 `51/53` 通过 + `2` skipped（上游原生 `win32` skip 与非提权文件符号链接设置 `EPERM`），POSIX 预期 `53/53`。
   - `upstream/dsh.lock`（`[leaves."035"]` + 1 条 `scc_peer_sources`）、两份 TOML 映射（合计 34 项符号）、双端探针 `tools/dsh/probes/boot-util-fs{,-types}.ts`、`boot_util_fs.spec.at` 与 `test_dsh_035_boot_util_fs.py` 齐全、无桩代码或硬编码结果。

---

## 2. 纯 Auto、桶边界与独立复验输出

1. **禁止项扫描**：`packages/util/**/*.at`（共 23 个 `.at` 文件）中 `use.rs` / `extern "C"` 为 **0 匹配**。
2. **跨包桶边界**：两包及测试全部经 `cosmokit.index.*`、`cordis.index.*`、`schemastery.index.*`、`home_paths.index.*`、`atomic_write.index.*` 导入，无任何子模块绕过。
3. **`wt-guard`**：`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-035/auto-musk` 输出 `clean`。
4. **独立复审机在 `67b60d1b` 实测**：
   - `python -B tools/dsh/verify.py check-source 035 --repo D:/github/deepseek-harness` -> `PASS`（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=34`，`covered_source_count=48`，`unique_source_count=23`）
   - `python -B tools/dsh/verify.py compare 035 --repo D:/github/deepseek-harness` -> `PASS`（`vitest=51/51`, `vitest_total_count=53`, `vitest_pending_count=2`, `exits.type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`, `binary_sha256=3d9ea11e7279f88de0699a550f139373cf67a3146aa926c227f51e13c273e6eb`）
   - `python -B -m unittest tests.test_dsh_035_boot_util_fs.Plan035BootUtilFsTest.test_01_check_source_and_purity tests.test_dsh_035_boot_util_fs.Plan035BootUtilFsTest.test_04_typeprobe_and_cross_pkg_controls -v` -> `Ran 2 tests in 95.419s — OK`
   - `git status --short` 为空（干净工作树）。

---

## 3. 遗留非阻塞项（`4`）

1. **`[NB-01]` Plan 文档表述与收尾状态更新**（已在本收尾 `T-07` 关闭）：`docs/plans/035-dsh-boot-util-fs.md` §2.2 曾提及 `i64 & 0xffffffff` 而实际代码使用更稳妥的 `u16 [hi, lo]` 双半字；已同步修订表述并将 `status: done`、`current_step: 7` 与 `T-02`–`T-07` 全勾选归档（注：`(orig_bytes % 536870912) * 8` 适用于 `< 256 MiB` UTF-8 输入，远超锁记录等实际文本场景）。
2. **`[NB-02]` Plan 归档前清单状态滞后**（已由 `[NB-01]` 同批关闭）。
3. **`[NB-03]` 细微语义/命名细节**：`root_display` 采用平台一致的 `path_key_eq`（Win32 不区分大小写）；`lk_op_err` 在 `operation` 已抛错时静默吞掉释放锁失败以免掩盖主错误；测试辅助函数 `replace_prefix_ci` 当前执行精确比较。
4. **`[NB-04]` `upstream/dsh.lock` 单测字段组织**：与 `PLAN-034` 一致，`home-paths.spec.ts` 在 `dsh.lock` 的 `test` 字段校验 blob，`atomic-write.spec.ts` 通过 `PLAN_SPECS["035"].extra_upstream_specs` 与 `atomic-write/src/index.toml` 登记追踪。
