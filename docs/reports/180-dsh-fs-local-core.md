# 交付报告 — PLAN-180 (`@deepseek-ai/dsh-fs-local` 第 1/2 片)

- **状态**: 已完成（已通过独立只读复审 `VERDICT: PASS`，0 blocking）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **包覆盖范围**: `2/3` 文件（纯 Auto，零 `.rs`；`index.ts` 交接 `PLAN-181` 闭合）
  - `packages/fs/fs-local/src/win32.ts`（`6f459898a90367694f0247dd76938559756cd0f6`）→ `packages/fs/fs-local/src/win32.at`
  - `packages/fs/fs-local/src/fsio.ts`（`c6959128a48fd83b5fe87a1817482d08f895aff0`）→ `packages/fs/fs-local/src/fsio.at`
- **前置叶节点**: `066`（`dsh-fs`）
- **分支提交**: `990e0da`

## 交付内容

1. **`win32.at`**: `to_namespaced_path`、`read_file_dacl_win32`、`copy_file_dacl_win32`（`DACL | PROTECTED_DACL = 2147483652`）、`replace_file_win32` 及 Win32 错误码映射；`koffi` DLL 绑定经 `set_win32_bindings`/`reset_win32_bindings` 接缝抽象（披露于 `win32.toml` `[gaps]`）。
2. **`fsio.at`**: 全部 23 项上游导出与类型、`fsio_str_gt` 字符串比较助手、`fsio_encode_utf8`/`fsio_decode_utf8_fatal`（纯整数运算，支持流式跨块 `carry`），以及供 `PLAN-180`～`182` 复用的确定性内存宿主 `create_memory_fs_host`（接缝与精简边界披露于 `fsio.toml` `[gaps]`）。

## 验证结果

- `check-source 180`: `PASS`（`symbols=26`, `manifests=397`, `vendor=9`）
- `compare 180`: `PASS`（`vitest=74/74`、`pending=15`、`total=89`、`auto_cases=3`、`traces=6`、`bin_sha256=e80bb330a84b8f42`）
- `tests.test_dsh_180_fs_local_core`: `4/4 OK`（`1789.807s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）
- 独立复审: `VERDICT: PASS`（0 blocking，[复审报告](../reviews/180-dsh-fs-local-core.md)）
- Windows 下排除的 9 项非特权 symlink `EPERM` 用例已逐条记录于归档计划 [180-dsh-fs-local-core.md](../plans/archived/180-dsh-fs-local-core.md)。
