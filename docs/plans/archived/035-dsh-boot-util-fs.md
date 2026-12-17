---
plan_id: PLAN-035
status: done
feature_name: R3-B 启动前置宿主文件系统工具包（Home-Paths / Atomic-Write）
author: [Antigravity]
created_at: 2026-12-18
updated_at: 2026-12-18
plan_revision: 1
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-035 · R3-B 启动前置宿主文件系统工具包（Home-Paths / Atomic-Write）

## 0. 变更摘要

R3-B 第三片，前置为 `PLAN-010`、`PLAN-027`、`PLAN-034`。本计划以纯 Auto 原生交付 `app-boot` 与 `config-editor` 直接依赖的两个高内聚宿主文件系统工具包（2 个包、2 个源文件，共 437 行 TS，对应冻结 RC 两份 spec 合计 53 项 Vitest）：
- `@deepseek-ai/dsh-home-paths`（`packages/util/home-paths/src/index.ts`，178 行，原测 `home-paths.spec.ts` 17 项）
- `@deepseek-ai/dsh-atomic-write`（`packages/util/atomic-write/src/index.ts`，259 行，原测 `atomic-write.spec.ts` 36 项）

（`packages/util/values` 与 `packages/util/native-command` 按高内聚粒度分别拆为后续 `PLAN-036`、`PLAN-037`。）

## 1. 目标

- 新增纯 Auto 包：
  - `packages/util/home-paths/`（`pac.at`、`src/index.at`）：镜像 6 项常量、`defaultDshHome`/`defaultAgentsHome`、`expandHomePath`、`resolveDshHome`/`resolveAgentsHome`、`dshHomePath`/`dshCachePath`、`dshHomeDisplay`/`agentsHomeDisplay` 与异步 `canonicalizeWatchPath`（支持 `HomePathsMemoryFs` 目录/文件/junction 符号链接解析、缺失后缀回溯与非目录祖先 `ENOTDIR` 校验）。
  - `packages/util/atomic-write/`（`pac.at`、`src/index.at`）：镜像 6 项常量、`WriteFileAtomicOptions`/`FileLockOptions`、纯 Auto FIPS 180-4 `sha256_hex`、`isTransientWindowsRenameError`/`renameAtomicTemp`/`writeFileAtomic`（随机后缀独占临时文件 + rename + Win32 瞬态重试）、`isLockContention`/`holderExited`/`readLockRecord`/`takeOverExitedLock`/`withFileLock`（跨进程独占锁、死锁接管 claim 文件、PID/int32/自身边界与可取消异步等待）。
- 扩展 `tools/dsh/verify.py` 新增 `PlanSpec.vitest_exclude_names` 并注册 `PLAN_SPECS["035"]`；更新 `upstream/dsh.lock`（`[leaves."035"]` + `atomic-write` peer）；新增 2 份 TOML 映射、`tools/dsh/probes/boot-util-fs{,-types}.ts`、`packages/util/home-paths/tests/boot_util_fs.spec.at` 与 `tests/test_dsh_035_boot_util_fs.py`。

## 2. 架构方案

1. **纯 Auto 与零外部运行时边界**：保持零 `use.rs`、零 `extern "C"`，跨包 `use` 仅经 `cosmokit.index.*` 与 `cordis.index.*`。
2. **宿主文件系统与时钟可注入抽象**：
   - `home-paths` 提供 `HomePathsMemoryFs` 及全局宿主设置函数（`set_home_paths_win32`/`homedir`/`cwd`/`env`/`fs`/`reset`）与跨平台路径规范化（`win32` 与 `posix`）。
   - `atomic-write` 提供 `AtomicWriteMemoryHost`（内存文件/目录/符号链接、`lstat`/`wx`/`rm`/`rename`、虚拟时钟与 `AbortSignal`、Win32/POSIX 切换及故障注入钩子），并结合纯 Auto `u16 [hi, lo]` 双半字算术实现 FIPS 180-4 `sha256_hex`（避免 `i32` 溢出）。上述差异完整登记于对应 `[gaps]`。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与冻结 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树 `D:/autostack/.wt/musk-035/auto-musk`（分支 `plan-035-dev`），零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md) · 冻结源码 `9c2670d3bce5275e0d1610272958121af87787bb`：
- `packages/util/home-paths/src/index.ts`（blob `c9787be24a38414808aebe23a05b4b6e560f8f96`；原测 `home-paths.spec.ts` 17 项）
- `packages/util/atomic-write/src/index.ts`（blob `60e2c67b8cc31f591f76bf0f8781bb7f6ef2cbdc`；原测 `atomic-write.spec.ts` 36 项；Win32 非提权环境受 `EPERM symlink` 权限约束需按设计记实过滤该条文件符号链接写测，并在 Auto `AtomicWriteMemoryHost` 补测等价行为）

## 5. 详细设计

- 更新：`docs/roadmaps/native-harness.md`、`upstream/dsh.lock`（`[leaves."035"]`）、`tools/dsh/verify.py`（`vitest_exclude_names` + `PLAN_SPECS["035"]`）。
- 新增：`docs/plans/035-dsh-boot-util-fs.md`、2 个 Auto 包源码与测试、2 份 TOML 映射、`tools/dsh/probes/boot-util-fs{,-types}.ts`、`tests/test_dsh_035_boot_util_fs.py`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-035` 2 包 2 文件映射、双端轨迹、51/53 Win32 Vitest（及诚实跳过说明）、变异负控与回归结果。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 035 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 035 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_035_boot_util_fs.py
```

- V-01 `home-paths` 解析与展示：6 常量、`expandHomePath`（`~`/`~/`/`~\`/非 `~` 前缀/`~other/`）、`resolveDshHome`/`resolveAgentsHome`（显式配置 > 环境变量 > 默认、空串/纯空白环境变量视同未设置）、`dshHomeDisplay`/`agentsHomeDisplay`。
- V-02 `home-paths` 缓存路径与监听路径规范化：`dshHomePath`、`dshCachePath`（字符串首参 / `{ dshHome }` 对象 / 空参）、`canonicalizeWatchPath`（junction/symlink 祖先展开与缺失后缀保留、文件祖先 `ENOTDIR`）。
- V-03 `atomic-write` 原子写入与常规锁：`writeFileAtomic` 二进制内容保留与嵌套目录创建（零残留 `.tmp`）；`withFileLock` 正常获取/返回/清理、异常释放及无效父目录 `ENOENT` 前置拒绝。
- V-04 `atomic-write` 锁竞争、接管、`sha256_hex` 与故障注入：`AbortSignal` 已中止与等待中止、无效/越界/自身/不可读锁记录超时、`EXITED_PID` 接管与 `.takeover-${sha256}` claim 冲突验证；Auto 端补齐 Win32 瞬态 rename 重试、未确认 `EPERM` 单次重试、`afterClaim` 继任者保护、符号链接目标原地替换等全分支 + 4 项语义变异负控与 `tsc`/Auto 跨包正反控。
- V-05 回归：`check-source` + `compare`（`010`/`027`/`034`）与 `tests/test_dsh_011_verify_contract.py`。

## 7. 验收标准

- AC-01 纯 Auto（零 `use.rs`/零 `extern "C"`/全经桶入口导入），`check-source 035` 通过。
- AC-02 `compare 035` 跑通 RC 两份 Vitest（Win32 合计 `51/53` 通过 + 2 项受控跳过；POSIX `53/53`）与双端 4 案 8 步轨迹全同（`first_diff=None`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS|4`）。
- AC-03 `tests/test_dsh_035_boot_util_fs.py` 4/4 与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、Roadmap 收尾、归档、`--ff-only` 合入清理与主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-035` worktree、编写 `docs/plans/035-dsh-boot-util-fs.md` 并更新路线新增 `PLAN-035`
- [x] **T-02**: 实现 2 个纯 Auto 包（`packages/util/home-paths` 与 `packages/util/atomic-write`）
- [x] **T-03**: 扩展 `upstream/dsh.lock` 与 `tools/dsh/verify.py`（`vitest_exclude_names` + `PLAN_SPECS["035"]`），编写 2 份 TOML 映射、双端探针、`boot_util_fs.spec.at` 与 `test_dsh_035_boot_util_fs.py`
- [x] **T-04**: 运行 `check-source 035`、`compare 035`（Vitest + `8` traces）与全套单测修复至全绿（`4/4 OK`）
- [x] **T-05**: 运行 V-05 回归（`010`/`027`/`034`/`011` 全绿）、`wt-guard` 与纯净性检查，提交 `plan-035-dev` 基线
- [x] **T-06**: 执行独立复审并产出 `docs/reviews/035-dsh-boot-util-fs.md`（`VERDICT: PASS`，`blocking_findings: 0`）
- [x] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验
