# PLAN-276 交付报告：`@deepseek-ai/dsh-host-directory-picker-native`

- **状态**: 已完成（整包闭合 7/7）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **开发分支提交**: `89332a2`（实现）+ `e7070f5`（复审修复）

## 交付范围
纯 Auto 移植 `@deepseek-ai/dsh-host-directory-picker-native` 全部 7 个源码模块（零 Rust/FFI）：
- `packages/host/directory-picker-native/src/win32_dialog_logic.at`（`HRESULT_CANCELLED`、`FOS_*`、`hresult_unsigned_hex`、`run_folder_dialog`）
- `packages/host/directory-picker-native/src/win32_dialog_bindings.at`（显式 fail-loud 纯 Auto 边界）
- `packages/host/directory-picker-native/src/win32_dialog_worker.at`（worker 错误文案与 IPC 消息构造）
- `packages/host/directory-picker-native/src/win32_dialog_host.at`（re-export `close_thread_windows` + fail-loud `spawn_dialog_worker`）
- `packages/host/directory-picker-native/src/win32_dialog.at`（`pick_win32_directory` 单次结算与中止竞态处理）
- `packages/host/directory-picker-native/src/native_picker.at`（`darwin`/`win32`/`linux` `zenity`→`kdialog` 回退与不支持平台拒绝）
- `packages/host/directory-picker-native/src/index.at`（`CAPABILITY_KIND`、`pick_native_directory`、`create_native_directory_picker`）

## 验证结果
- `check-source 276`: PASS（`manifests=397 vendor=9 symbols=14`）
- `compare 276`: PASS（`vitest=54/54` + 1 上游 win32 `skipIf` = `55`, `auto_cases=3 traces=3 bin_sha256=c0d36feccd2bb113`）
- `unittest tests.test_dsh_276_host_directory_picker_native`: **`Ran 4 tests in 1013.658s — OK`**（5/5 变异严格击杀）
- 独立复审: Round-2 **`VERDICT: PASS`（0 阻塞项）**。

## 已知差距（详见各模块 `.toml` `[gaps]`）
- `koffi_com_ffi`、`child_process_spawn`、`child_ipc_entrypoint`、`close_retry_timer`、`host_runner_seam`、`native_picker_subclass`（`instanceof NativeDirectoryPicker`）均已在对应 `.toml` 中登记。
