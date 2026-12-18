# PLAN-037 交付报告 · 启动前置本机命令与文件打开器（`@deepseek-ai/dsh-native-command`）

> 2026-12-18。[归档 Plan](../plans/archived/037-dsh-native-command.md) · [独立复审](../reviews/037-dsh-native-command.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-b--启动装配命令行与设置cmdline--app-boot--config-editor--settings)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-native-command`（`packages/util/native-command/src/*.ts` 共 9 份无环源文件 1,052 行；伴随 7 份 Vitest 合计 96 项，Win32 `95` 通过 + `1` Linux 原生 skip）。
- **阶段定位**：**R3-B 第五片**（衔接 `PLAN-010`/`022`/`027`），为 `app-boot` 与桌面整合提供无 shell 命令调度、WSL 环境探测、跨平台路径/文本/文件管理器打开及关联应用查询启动。

## 交付范围

- **纯 Auto `packages/util/native-command/`（[`pac.at`](../../packages/util/native-command/pac.at) + 9 份 `src/*.at`）**：
  - `types.at`：`NativeFileApplication`、`parse_native_file_applications`（严格数组/对象/非空 `id`/合法 `data:image/(png|svg+xml);base64,...` 校验）与 `utf8_str_to_base64`/`bytes_to_base64`。
  - `host_environment.at`：`HostEnvironmentFacts`、`is_wsl` 与可注入环境默认值。
  - `runner.at`：`NativeCommandRunner`、`run_native_command`、可注入默认执行器、`nc_make_abort_controller` 与 `nc_throw_if_aborted`。
  - `path_opener.at`：`can_open_native_path`、`native_file_manager`、`reveal_native_path`、`open_native_path`、`open_native_associated_path`、`open_native_text_file`、Explorer `file://` URI 编码（非 ASCII 保留与 `,`/`=`/`#`/`%` 转义）及 macOS `LSHandlerPreferredVersions` 剔除。
  - `desktop_entry.at`：`DesktopIcon`、`desktop_entry_fields`、`desktop_data_directories`、`desktop_application_icon` 与纯 Auto 内存文件系统宿主 `NativeCommandFs`（`nc_fs_*`）。
  - `file_applications_linux.at`：`linux_file_applications`（GIO content-type/mime、嵌套 `.desktop` 查找、locale 回退、`Hidden=true` 过滤与 Base64 图标数据 URI）。
  - `file_applications_windows.at`：`windows_file_applications`（UTF-8 BOM `.ps1` + Base64 路径/应用参数 + STA PowerShell `-File` 调度与退出强制清理临时目录）。
  - `file_applications.at`：`native_file_applications`、`open_native_file_application`（WSL 路径转换、macOS `bundle+name` `default`/数字版本去重与未去重全列表校验）。
  - `index.at`：纯 `pub use` 包桶重导出全部 19 项公开符号。
- **验证基建与对照产物**：扩展 [`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["037"]`）、更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."037"]` + 8 条 `scc_peer_sources`）、新增 9 份 TOML 映射（[`upstream/maps/packages/util/native-command/src/`](../../upstream/maps/packages/util/native-command/src/index.toml)）、[`tools/dsh/probes/native-command.ts`](../../tools/dsh/probes/native-command.ts)、[`tools/dsh/probes/native-command-types.ts`](../../tools/dsh/probes/native-command-types.ts)、[`packages/util/native-command/tests/native_command.spec.at`](../../packages/util/native-command/tests/native_command.spec.at) 与 [`tests/test_dsh_037_native_command.py`](../../tests/test_dsh_037_native_command.py)。全仓库零原生绑定，跨包 `use` 仅经 `<pkg>.index.*`。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | 7 份 spec（`path-opener` 60 + `file-applications` 18 + `host-environment` 8 + `native-command` 4 + `file-applications-linux` 4 + `file-applications-windows` 1 + `linux-native` 1） | **Win32 `vitest = 95/96` passed + `1` skipped**（Linux 原生 `file-applications-linux-native.spec.ts` 按平台自动跳过） |
| **双端行为对照（TS RC vs Auto A2R）** | [`native-command.ts`](../../tools/dsh/probes/native-command.ts) vs [`native_command.spec.at`](../../packages/util/native-command/tests/native_command.spec.at) | **`compare 037` `auto_cases=4, traces=8, first_diff=null`**（`exits.type_probe=0`、`engine="a2r"`、`legacy_dispatches=0`、复审 `bin_sha256=077e1ad83885661c`） |
| **来源、单测、变异与跨包消费** | [`test_dsh_037_native_command.py`](../../tests/test_dsh_037_native_command.py)、`wt-guard` | `check-source 037` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=42`）；全套 `unittest` **`4/4 OK`**（`777.558s`；含来源/桶绕过负控、4 项语义变异负控、`tsc` 正反探针与 `native_command.index.*` 跨包消费正反例）；`packages/util/**/*.at` 零禁止项、`wt-guard` `clean` |
| **跨期回归（V-05）** | `010`、`022`、`027`、`036`、`011` | `compare 010`（`4` traces）、`compare 022`（`17/17` Vitest + `7` traces）、`compare 027`（`8` traces）、`compare 036`（`102/102` Vitest + `8` traces）与 `test_dsh_011_verify_contract.py`（`4/4 OK`，`162.274s`）全部通过 |

## 提交记录（`plan-037-dev`）

| 提交 | 内容 |
|---|---|
| `5586560` | `plan-037: implement @deepseek-ai/dsh-native-command in pure Auto`（首轮独立复审通过 `blocking_findings: 0`） |
| 收尾文档提交 | T-06 独立复审报告（[`037-dsh-native-command.md`](../reviews/037-dsh-native-command.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1 SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/037-dsh-native-command.md`](../plans/archived/037-dsh-native-command.md) |
