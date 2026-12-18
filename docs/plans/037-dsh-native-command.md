---
plan_id: PLAN-037
status: in_progress
feature_name: R3-B 启动前置本机命令与文件打开器（@deepseek-ai/dsh-native-command）
author: [Antigravity]
created_at: 2026-12-18
updated_at: 2026-12-18
plan_revision: 1
current_step: 1
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-037 · R3-B 启动前置本机命令与文件打开器（`@deepseek-ai/dsh-native-command`）

## 0. 变更摘要

R3-B 第五片，按冻结基线 `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）以纯 Auto 原生交付 `@deepseek-ai/dsh-native-command`（1 个包、9 个无环源文件，合计 1,052 行 TS，对应 7 份 Vitest 原测合计 96 项，Win32 `95/96` 通过 + `1` Linux 原生测试受控跳过）：
- `packages/util/native-command/src/types.ts`（blob `5af42bb996e07881698c22c326ec9a22cc900ee5`）
- `packages/util/native-command/src/host-environment.ts`（blob `39448b42b5c235926e1a99c023fe2007f92f6b45`）
- `packages/util/native-command/src/runner.ts`（blob `a362176e980c86cb468b5c4bf5b0a35805101654`）
- `packages/util/native-command/src/path-opener.ts`（blob `abd9bcba4205fb6c48a3635d57c1941890fba4e2`）
- `packages/util/native-command/src/desktop-entry.ts`（blob `b2589aabb40646abd53f0a12d33b90251cb9289f`）
- `packages/util/native-command/src/file-applications-linux.ts`（blob `b075f8db6ed7376e898f1596aea856a1fac980c8`）
- `packages/util/native-command/src/file-applications-windows.ts`（blob `3eb762ac6502b062af7b9cde29a24f7ea97078e9`）
- `packages/util/native-command/src/file-applications.ts`（blob `9d0ce045421046a4316a190b164b4a964fc54e8b`）
- `packages/util/native-command/src/index.ts`（blob `0aa0125dacb1c3e8f8b011d8e4f01c2610cdaebb`）

## 1. 目标

- 新增纯 Auto 包 `packages/util/native-command/`（`pac.at`、`src/{types,host_environment,runner,path_opener,desktop_entry,file_applications_linux,file_applications_windows,file_applications,index}.at`）：
  - `types.at`：`NativeFileApplication` 与 `parse_native_file_applications`（校验数组、对象必需键及 `png`/`svg+xml` base64 data URL 规则）。
  - `host_environment.at`：`HostEnvironmentFacts`、`is_wsl` 与可注入环境宿主钩子（`set_host_environment_defaults` / `reset_host_environment_defaults` 等）。
  - `runner.at`：`NativeCommandRunner`、`run_native_command`、可注入默认执行器、`AbortSignal` 与带 `code`/`stdout`/`stderr`/`cause` 的错误封装。
  - `path_opener.at`：`PathOpenerRunner`、`PathOpenerInternals`、`NativeFileManager`、`can_open_native_path`、`native_file_manager`、`reveal_native_path`、`open_native_path`、`open_native_associated_path` 与 `open_native_text_file`（精确镜像 Windows `explorerTarget` `file://` URL 非 ASCII 解码与 `,`/`=` 编码、Explorer exit 1 委派接受与取消优先、macOS LaunchServices plist 解析与 `$BROWSER` 回退、WSL `wslpath -w` 转交）。
  - `desktop_entry.at`：`DesktopIcon`、`desktop_entry_fields`、`desktop_data_directories`、`desktop_application_icon` 与可注入内存文件系统宿主（`nc_fs_*`）。
  - `file_applications_linux.at`：`linux_file_applications`（GIO content-type 与 mime 默认/列表去重、嵌套 `.desktop` 查找、locale 回退、图标读取与 base64 data URL 编码）。
  - `file_applications_windows.at`：`windows_file_applications`（Base64 UTF-8 编码、带 UTF-8 BOM 临时 `.ps1` 生成与 `WINDOWS_ASSOCIATIONS` C# 源码、`powershell.exe -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass -File` 与退出强制清理临时目录）。
  - `file_applications.at`：`native_file_applications`、`open_native_file_application`（WSL 转交、macOS JXA 查找与 bundle+name `default`/数字版本去重、未去重全列表发射校验）。
  - `index.at`：纯 `pub use` 包桶重导出全部 17 项公开符号。
- 更新 `upstream/dsh.lock`（`[leaves."037"]` + 8 条 `scc_peer_sources`）、新增 9 份 TOML 映射、扩展 `tools/dsh/verify.py`（`PLAN_SPECS["037"]`）、新增 `tools/dsh/probes/native-command{,-types}.ts`、`packages/util/native-command/tests/native_command.spec.at` 与 `tests/test_dsh_037_native_command.py`。

## 2. 架构方案

1. **零原生绑定纯 Auto**：全包零原生绑定（`use.rs` / `extern "C"` 禁绝出现），跨包 `use` 仅经 `cosmokit.index.*`、`schemastery.index.*`、`cordis.index.*` 与包内同行模块（最终汇总于 `native_command.index.*`）。
2. **可注入宿主边界 `[gaps]`**：通过纯 Auto 全局可注入环境事实、默认命令执行器与内存文件系统宿主（`NativeCommandFs`），确保 `openNativePath`、`revealNativePath`、`desktopApplicationIcon`、`linuxFileApplications`、`windowsFileApplications` 与 `nativeFileApplications`/`openNativeFileApplication` 的完整分支逻辑、错误传播、临时目录清理与 `AbortSignal` 语义可在无真实 GUI/Shell 子进程环境下精确双端对照，并完整登记于 TOML `[gaps]`。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与冻结 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树 `D:/autostack/.wt/musk-037/auto-musk`（分支 `plan-037-dev`），零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md) · 冻结源码 `9c2670d3bce5275e0d1610272958121af87787bb`：
- `packages/util/native-command/src/*.ts`（9 文件，1,052 行）与 `packages/util/native-command/tests/*.spec.ts`（7 份，合计 96 项）。

## 5. 详细设计

- 更新：`docs/roadmaps/native-harness.md`、`upstream/dsh.lock`（`[leaves."037"]`）、`tools/dsh/verify.py`（`PLAN_SPECS["037"]`）。
- 新增：`docs/plans/037-dsh-native-command.md`、`packages/util/native-command/` 9 源码文件、`pac.at` 与测试、9 份 TOML 映射、`tools/dsh/probes/native-command{,-types}.ts`、`tests/test_dsh_037_native_command.py`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-037` 1 包 9 文件映射、双端轨迹、`95/96`（Win32）Vitest、变异负控与回归结果。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 037 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 037 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_037_native_command.py
```

- V-01 环境检测与打开意图：`isWsl`、`canOpenNativePath`、`nativeFileManager`、`openNativePath`/`openNativeAssociatedPath`/`openNativeTextFile`、`.html`/`.svg` 浏览器优先与 macOS plist/`$BROWSER`/无支持平台错误。
- V-02 Windows Explorer 编码、`revealNativePath` 与取消优先级：`explorerTarget`（`C:\`、`\\?\C:\`、空格、`,`、`=`、`#`、`%`、`'`、CJK 非 ASCII 字面量与 `/select,`）、Explorer exit 1 委派与取消优先于 exit 1、`wslpath -w` 空结果拒绝。
- V-03 `.desktop`/XDG 图标、Linux GIO 关联与校验：`parseNativeFileApplications` 正反校验、`desktopEntryFields`（只读 `[Desktop Entry]`）、`desktopDataDirectories`、`desktopApplicationIcon` 尺寸/类型顺序、`linuxFileApplications` 与 locale/Hidden/icon base64。
- V-04 macOS 去重、Windows PowerShell 脚本与启动校验：`nativeFileApplications`（JXA `icons` vs `handlers`）、`dedupeMacApplications`、`openNativeFileApplication`（显示层未收录但仍注册的副本可打开，未注册拒绝）、`windowsFileApplications` 临时 BOM 脚本编码与清理、`tsc`/Auto 跨包正反控 + 4 项语义变异负控。
- V-05 回归：`compare 010`/`022`/`027`/`036` 与 `tests/test_dsh_011_verify_contract.py`。

## 7. 验收标准

- AC-01 纯 Auto（零原生绑定/全经桶入口导入），`check-source 037` 通过。
- AC-02 `compare 037` 跑通 RC 7 份 Vitest（Win32 `95/95` 通过、`1` pending、`96` total）与双端 4 案 8 步轨迹全同（`first_diff=None`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS|4`）。
- AC-03 `tests/test_dsh_037_native_command.py` 4/4 与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、Roadmap 收尾、归档、`--ff-only` 合入清理与主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-037` worktree、编写 `docs/plans/037-dsh-native-command.md` 并更新路线新增 `PLAN-037`
- [ ] **T-02**: 实现纯 Auto `packages/util/native-command/`（`pac.at` 与 9 份 `src/*.at` 模块）
- [ ] **T-03**: 更新 `upstream/dsh.lock` 与 `tools/dsh/verify.py`（`PLAN_SPECS["037"]`），编写 9 份 TOML 映射、双端探针、`native_command.spec.at` 与 `test_dsh_037_native_command.py`
- [ ] **T-04**: 运行 `check-source 037`、`compare 037`（`95/95` Win32 Vitest + `8` traces）与全套单测修复至全绿（`4/4 OK`）
- [ ] **T-05**: 运行 V-05 回归（`010`/`022`/`027`/`036`/`011` 全绿）、`wt-guard` 与纯净性检查，提交 `plan-037-dev` 基线
- [ ] **T-06**: 执行独立复审并产出 `docs/reviews/037-dsh-native-command.md`（`VERDICT: PASS`，`blocking_findings: 0`）
- [ ] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验
