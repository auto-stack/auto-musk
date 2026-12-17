# PLAN-035 交付报告 · 启动前置宿主文件系统工具包（Home-Paths / Atomic-Write）

> 2026-12-18。[归档 Plan](../plans/archived/035-dsh-boot-util-fs.md) · [独立复审](../reviews/035-dsh-boot-util-fs.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-b--启动装配命令行与设置cmdline--app-boot--config-editor--settings)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `@deepseek-ai/dsh-home-paths`：`packages/util/home-paths/src/index.ts`（blob `c9787be24a38414808aebe23a05b4b6e560f8f96`，178 行；原测 `home-paths.spec.ts` 17 项，blob `1cbc3b3ad91f5a966c392199ea87571c0ccc9c1f`）
  - `@deepseek-ai/dsh-atomic-write`：`packages/util/atomic-write/src/index.ts`（blob `60e2c67b8cc31f591f76bf0f8781bb7f6ef2cbdc`，259 行；原测 `atomic-write.spec.ts` 36 项，blob `13cfd18a7ded5f8f6d8aeedd8f93670e55b7561a`）
- **阶段定位**：**R3-B 第三片**（衔接 `PLAN-010`/`027`/`034`），为 `app-boot` 与 `config-editor` 提供用户主目录解析、监听路径规范化、原子文件替换与跨进程写锁协议。

## 交付范围

- **纯 Auto `packages/util/home-paths/`（[`pac.at`](../../packages/util/home-paths/pac.at)、[`src/index.at`](../../packages/util/home-paths/src/index.at)）**：
  - 镜像全部 18 项符号：6 项路径常量（`DSH_HOME_DIR_NAME`、`DEFAULT_DSH_HOME_DISPLAY`、`DSH_HOME_ENV`、`AGENTS_HOME_DIR_NAME`、`DEFAULT_AGENTS_HOME_DISPLAY`、`AGENTS_HOME_ENV`）、`default_dsh_home` / `default_agents_home`、`expand_home_path`（`~`/`~/`/`~\`）、`resolve_dsh_home` / `resolve_agents_home`（显式配置 > 非空白环境变量 > 默认）、`dsh_home_path` / `dsh_cache_path`（字符串与 `{ dshHome }` 双形式重载）、`dsh_home_display` / `agents_home_display` 与异步 `canonicalize_watch_path`（junction/symlink 祖先展开、缺失后缀恢复与非目录祖先 `ENOTDIR` 拒绝），配套 `HomePathsMemoryFs` 与 Win32/POSIX 路径辅助。
- **纯 Auto `packages/util/atomic-write/`（[`pac.at`](../../packages/util/atomic-write/pac.at)、[`src/index.at`](../../packages/util/atomic-write/src/index.at)）**：
  - 镜像全部 16 项符号：`WINDOWS_RENAME_RETRY_*` / `LOCK_RETRY_*` / `DEFAULT_LOCK_WAIT_MS`、`WriteFileAtomicOptions`、`FileLockOptions`、`is_transient_windows_rename_error`、`rename_atomic_temp`、`write_file_atomic`、`is_lock_contention`、`holder_exited`（严格 `\d+\n`、非 `0`、不越界 `2147483647`、不接管自身 PID）、`read_lock_record`、`take_over_exited_lock`（SHA-256 claim 文件串口接管）与 `with_file_lock`（未确认 `EPERM` 单次重试、指数退避超时与 `AbortSignal` 取消），附纯 Auto FIPS 180-4 `sha256_hex`（`u16 [hi, lo]` 双半字算术）、`AtomicWriteMemoryHost` 与虚拟定时器/故障注入测试钩子。
- **验证基建与对照产物**：扩展 [`tools/dsh/verify.py`](../../tools/dsh/verify.py)（新增 `PlanSpec.vitest_exclude_names` 并严格校验 skipped 状态与 `PLAN_SPECS["035"]`）、更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."035"]` + 1 条 peer）、新增 2 份 TOML 映射（[`home-paths/src/index.toml`](../../upstream/maps/packages/util/home-paths/src/index.toml)、[`atomic-write/src/index.toml`](../../upstream/maps/packages/util/atomic-write/src/index.toml)）、[`tools/dsh/probes/boot-util-fs.ts`](../../tools/dsh/probes/boot-util-fs.ts)、[`tools/dsh/probes/boot-util-fs-types.ts`](../../tools/dsh/probes/boot-util-fs-types.ts)、[`packages/util/home-paths/tests/boot_util_fs.spec.at`](../../packages/util/home-paths/tests/boot_util_fs.spec.at) 与 [`tests/test_dsh_035_boot_util_fs.py`](../../tests/test_dsh_035_boot_util_fs.py)。全仓库零原生绑定，跨包 `use` 仅经 `<pkg>.index.*`。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | `home-paths.spec.ts`（17）+ `atomic-write.spec.ts`（36） | **Win32 `vitest = 51/53` passed + `2` skipped**（含上游自跳过 `takes over the lock of a process that really exited` 与非提权环境文件 symlink `EPERM` 排除项 `replaces a symlinked target itself without writing through to the referent`；Auto `AtomicWriteMemoryHost` 补跑等价符号链接替换测试通过） |
| **双端行为对照（TS RC vs Auto A2R）** | [`boot-util-fs.ts`](../../tools/dsh/probes/boot-util-fs.ts) vs [`boot_util_fs.spec.at`](../../packages/util/home-paths/tests/boot_util_fs.spec.at) | **`compare 035` `auto_cases=4, traces=8, first_diff=null`**（`exits.type_probe=0`、`engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=9078ef86177e8c25` / 复审 `3d9ea11e7279f88d`；含 Node `node:crypto` vs 纯 Auto `sha256_hex` `.takeover-*` 16 位摘要逐字节一致） |
| **来源、单测、变异与跨包消费** | [`test_dsh_035_boot_util_fs.py`](../../tests/test_dsh_035_boot_util_fs.py)、`wt-guard` | `check-source 035` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=34`）；全套 `unittest` **`4/4 OK`**（`689.501s`；含来源/桶绕过负控、4 项语义变异负控、`tsc` 正反探针与双包 `.index.*` 跨包消费正反例）；`packages/util` 23 个 `.at` 文件零禁止项、`wt-guard` `clean` |
| **跨期回归（V-05）** | `010`、`027`、`034`、`011` | `compare 010`（`4` traces）、`compare 027`（`8` traces）、`compare 034`（`18/18` Vitest + `8` traces）与 `test_dsh_011_verify_contract.py`（`4/4 OK`，`101.945s`）全部通过 |

## 提交记录（`plan-035-dev`）

| 提交 | 内容 |
|---|---|
| `67b60d1` | `plan-035: implement home-paths and atomic-write in pure Auto`（首轮独立复审通过 `blocking_findings: 0`） |
| 收尾文档提交 | T-06 独立复审报告（[`035-dsh-boot-util-fs.md`](../reviews/035-dsh-boot-util-fs.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1 SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/035-dsh-boot-util-fs.md`](../plans/archived/035-dsh-boot-util-fs.md) |
