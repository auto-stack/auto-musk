# PLAN-151 独立复审 · `@deepseek-ai/dsh-util-file-drag`（1/1）

- **复审日期**：2026-12-28
- **被审提交**：`plan-151-dev` @ `fb47942766976a69c37677bc1c3f044d209155a9`（基线 `3dbc8a0`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **结论**：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 1`）

## 审计摘要

1. **Diff 与范围**：10 文件（`+975`，零删除，无 `__pycache__`/`.pyc`），严格限定于 `PLAN-151`。
2. **源码等价（1/1）**：7/7 导出（`FILE_DRAG_TOKEN_TYPE`、`FileDragHandle`、`FileDragRequestId`、`DragFileName`、`DesktopFileSource`、`DesktopFileDrag`、`resolve_drag_file_name`）逐行对齐；非法字符清理、首尾点/空格裁剪与 `"file"` 回退、MIME 参数剥离与 ECMAScript 空白修剪、显式扩展名清理、兼容扩展名判定优先级、Windows 保留设备名（含上标 `¹²³`）、UTF-8 标量安全字节截断（32B 扩展名尾 + 255B 总长）全分支一致。
3. **纯度与规范**：零 `.rs`、零 CRLF、零禁用 token，跨包导入全部走 `*.index.*` barrel；5 项变异锚点均唯一。

## 非阻塞意见（1）

1. `fd_mime_extensions` 内嵌 43 项常用 MIME v4 映射表（均已与上游 `mime@4.1.1` `getExtension`/`getAllExtensions` 逐项零差异交叉核对），范围已在 `upstream/maps/packages/util/file-drag/src/index.toml` `[gaps].mime_table_scope` 记录。
