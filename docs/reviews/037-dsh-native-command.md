---
plan: PLAN-037
plan_id: PLAN-037
plan_revision: 1
stage: review
task_id: T-06
commit: 5586560b2d0fa25bf813b099a89f550d9fcedb8b
reviewed_commit: 5586560b2d0fa25bf813b099a89f550d9fcedb8b
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 5
reviewer: Independent Reviewer
reviewed_at: 2026-12-18
---

# PLAN-037 独立复审报告 · 启动前置本机命令与文件打开器（`@deepseek-ai/dsh-native-command`）

> **复审结论**：**`outcome: pass`**（首轮即通过于提交 `5586560b2d0fa25bf813b099a89f550d9fcedb8b`，`blocking_findings: 0`，`non_blocking_findings: 5`）。

- **Plan**：[037-dsh-native-command.md](../plans/archived/037-dsh-native-command.md)
- **Worktree**：`D:/autostack/.wt/musk-037/auto-musk`（分支 `plan-037-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`packages/util/native-command/src/*.ts`（9 文件 1,052 行）与 7 份 Vitest  specs（合计 96 项，Win32 `95` 通过 + `1` Linux 原生 skip）。

---

## 1. 审核要点与上游逐行核对

1. **`packages/util/native-command/`（`pac.at` 与 9 份 `src/*.at`）**：
   - 全包 19 项公开符号（13 函数 + 6 类型：`run_native_command`、`is_wsl`、`HostEnvironmentFacts`、`NativeCommandRunner`、`can_open_native_path`、`native_file_manager`、`reveal_native_path`、`open_native_path`、`open_native_associated_path`、`open_native_text_file`、`NativeFileManager`、`PathOpenerInternals`、`PathOpenerRunner`、`native_file_applications`、`open_native_file_application`、`NativeFileApplication`、`desktop_entry_fields`、`desktop_data_directories`、`desktop_application_icon`）纯 `pub use` 汇总于 `index.at`。
   - 对齐 `is_wsl`、`run_native_command`、`explorer_target`（`file://` URI 非 ASCII 字面量解码 + `,`/`=` 编码 + `\\?\` / `\\?\UNC\` 归一）、`run_explorer`（委派退出码 1 与取消优先）、`mac_bundle_for_https`（剔除嵌套 `LSHandlerPreferredVersions`）、`desktop_entry_fields`/`desktop_data_directories`/`desktop_application_icon`、`linux_file_applications`（GIO content-type + mime + 嵌套 `.desktop` + locale 回退 + `Hidden` 过滤 + Base64 PNG/SVG 图标）、`windows_file_applications`（BOM UTF-8 `.ps1` + Base64 路径/应用 + 退出清理临时目录）、`dedupe_mac_applications`（`default` > 最高数字点分版本）及 `open_native_file_application`（未折叠全列表校验）。
2. **验证驱动、锁文件与映射**：
   - `tools/dsh/verify.py` 注册 `PLAN_SPECS["037"]`（96 total，Win32 `95/95` + `1` pending，`--experimental-transform-types`，4 案 8 步双端轨迹）；`upstream/dsh.lock` 注册 `[leaves."037"]` + 8 条 `scc_peer_sources`；9 份 TOML 映射、`tools/dsh/probes/native-command{,-types}.ts`、`packages/util/native-command/tests/native_command.spec.at` 与 `tests/test_dsh_037_native_command.py` 完整一致。

---

## 2. 纯 Auto、桶边界与独立复验输出

1. **禁止项扫描**：`packages/util/**/*.at` 中 `use.rs` / `extern "C"` 为 **`0` 匹配**。
2. **`wt-guard`**：`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-037/auto-musk` 输出 `clean`。
3. **独立复审机在 `5586560b2d0fa25bf813b099a89f550d9fcedb8b` 实测**：
   - `python -B tools/dsh/verify.py check-source 037 --repo D:/github/deepseek-harness` -> `PASS`（`plan=037 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=42`）
   - `python -B tools/dsh/verify.py compare 037 --repo D:/github/deepseek-harness` -> `PASS`（`vitest=95/95`, `vitest_total_count=96`, `vitest_pending_count=1`, `exits.type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=077e1ad83885661c`）
   - `python -B -m unittest tests.test_dsh_037_native_command.Plan037NativeCommandTest.test_01_check_source_and_purity tests.test_dsh_037_native_command.Plan037NativeCommandTest.test_04_typeprobe_and_cross_pkg_controls -v` -> `Ran 2 tests in 114.085s — OK`
   - `git status -sb` clean (`## plan-037-dev`)。

---

## 3. 非阻塞观察项（`5`）

1. **`[NB-01]` 宿主嵌入脚本正文简化（`file_applications_windows.at` / `file_applications.at`）**：`windows_associations_csharp` 保留 COM 接口骨架并在 `Open`/`List` 使用轻量占位体，`mac_applications_jxa` 省略 AppKit `icons` 缩略图绘制与 `NSBundle` 查询逻辑（两者的真实 OS 行为已在 untouched Vitest 中实测，`index.toml` 已登记 `[gaps].injectable_host_boundary`，真机运行完整宿主脚本时需补齐完整正文）。
2. **`[NB-02]` dotfile 扩展名边界（`path_opener.at` `is_browser_document`）**：当前判定 `dot <= slash || dot < 0`，对字面名为 `/dir/.html` 的点文件返回 `true`，而 Node `path.extname('/dir/.html')` 返回 `""`。
3. **`[NB-03]` `desktop_entry.at` `nc_fs_write_text` 4 字节 UTF-8 分支**：构建 `_nc_bytes` 覆盖 1–3 字节 UTF-8 码点，未包含 `cp > 65535` 4 字节分支（`types.at:utf8_str_to_base64` 已含完整 1–4 字节编码；`_nc_texts` 原文不受影响）。
4. **`[NB-04]` 虚拟 `AbortSignal` Error-object reason 传播（`runner.at`）**：`NcAbortThrowFn` 与 `nc_throw_if_aborted` 仅在 `reason.tag() == JS_STR` 时提取自定义消息，对象型 `reason` 回退至 `"The operation was aborted"`。
5. **`[NB-05]` Plan 文档公开符号计数笔误（已在本收尾 `T-07` 关闭）**：`docs/plans/037-dsh-native-command.md` 第 43 行原写作 `"17 项公开符号"`，实际 `index.ts`、`index.at` 与 `index.toml` 均为 **19 项**；已于归档同步订正。
