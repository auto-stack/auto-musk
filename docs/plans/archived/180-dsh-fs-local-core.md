# PLAN-180: `@deepseek-ai/dsh-fs-local`（第 1/2 片：`win32.ts` + `fsio.ts`）

- **状态**: 已完成（已归档；独立复审 `VERDICT: PASS`，0 blocking）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **包覆盖范围**: `2/3` 文件（`index.ts` 交接 `PLAN-181` 闭合）
  - `packages/fs/fs-local/src/win32.ts`（blob `6f459898a90367694f0247dd76938559756cd0f6`）→ `packages/fs/fs-local/src/win32.at`
  - `packages/fs/fs-local/src/fsio.ts`（blob `c6959128a48fd83b5fe87a1817482d08f895aff0`）→ `packages/fs/fs-local/src/fsio.at`
- **前置叶节点**: `066`（`dsh-fs`）
- **上游测试**: `packages/fs/fs-local/tests/fsio.spec.ts`（blob `6c7379051deab76d1fe62488b88a7caf844ccc81`）+ `packages/fs/fs-local/tests/win32.spec.ts`（blob `4a8687d9e88aee5a2304b14fbba186ae33ab056b`）

## 目标与契约

1. `win32.at`: 纯 Auto `to_namespaced_path`、`read_file_dacl_win32`、`copy_file_dacl_win32`（`DACL | PROTECTED_DACL`）、`replace_file_win32` 及 Win32 错误码映射；`koffi` DLL 绑定经 `set_win32_bindings`/`reset_win32_bindings` 接缝抽象。
2. `fsio.at`: 纯 Auto 实现全部 23 项上游导出与类型（路径展开/显示/解析、`probe`/`probe_no_follow`、`list_directory`、`read_whole_text`/`read_whole_bytes`/`read_byte_window`/`stream_whole_text`、`write_file_atomic`/`remove_file`、`read_for_edit`/`read_text_for_diff`/`apply_literal_edit`/`normalize_line_endings`/`restore_line_endings`）以及可复用的确定性内存宿主接缝 `create_memory_fs_host`。

## 验收结果

- [x] `python -B tools/dsh/verify.py check-source 180 --repo D:/github/deepseek-harness` PASS（`symbols=26`）
- [x] `python -B tools/dsh/verify.py compare 180 --repo D:/github/deepseek-harness` PASS（`vitest=74/74`、`pending=15`、`total=89`、`traces=6`、`bin_sha256=e80bb330a84b8f42`）
- [x] `python -B -m unittest tests.test_dsh_180_fs_local_core -v` `4/4 OK`（`1789.807s`，5/5 变异被 `TS vs Auto divergence` 击杀）
- [x] 独立只读复审 `VERDICT: PASS`（0 blocking）
- **关联文档**: [交付报告](../reports/180-dsh-fs-local-core.md) · [复审报告](../reviews/180-dsh-fs-local-core.md)

### Windows 非特权 symlink 排除项（`tools/dsh/verify.py`）
1. `two paths to the same file via a symlink share one targetKey`
2. `keeps the key stable across create when an ancestor is a symlink`
3. `probeNoFollow reports symlinks without following them`
4. `lists direct children in stable order without reading content`
5. `derives child target keys from the listed parent identity`
6. `translates preflight metadata IO failures into FS_IO_ERROR`
7. `translates child resolution failures into structured listing errors`
8. `translates child permission failures into FS_PERMISSION_DENIED`
9. `classifies metadata, resolution, and read faults on a symlink loop`
