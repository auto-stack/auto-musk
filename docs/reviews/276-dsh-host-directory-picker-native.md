# PLAN-276 独立复审：`@deepseek-ai/dsh-host-directory-picker-native`

- **复审轮次**: Round-1（`89332a2`）→ Round-2（`e7070f5`）
- **结论**: **VERDICT: PASS**（0 阻塞项）
- **复审者**: 独立只读 `research` subagent（`d8c4d6ef-a157-46ea-8538-23cdea4386c4`）

## Round-1 发现与修复
1. **阻塞项**：`packages/host/directory-picker-native/tests/dsh_host_directory_picker_native.spec.at` 的 `case_3` 绕过 `create_native_directory_picker` 直接输出 `CAPABILITY_KIND`。
   - 修复（`e7070f5`）：在 `case_3` 中构造最小 fake `ctx`（`reflect.provide` / `effect`），真实调用 `create_native_directory_picker(ctx, JsVal.of_undefined())` 并读取 `svc.capability().kind`。
2. 顺带加固（`e7070f5`）：
   - `index.at` 的 `ndp_dispatch("pick")` 增加 `st.tag() == TAG_OBJECT` 防护。
   - `upstream/maps/packages/host/directory-picker-native/src/index.toml` 增加 `[gaps]` 记录 `native_picker_subclass`。
   - `tools/dsh/verify.py` 简化冗余条件 `expected_vitest_count=54`。

## Round-2 核验结果
- 上游锚点 `9c2670d3bce5275e0d1610272958121af87787bb` 下全部 7 份源码 blob、`package.json` blob、5 份 spec blob 及 `expected_static_imports`/`expected_type_imports` 均精确对齐。
- `MAC_PANEL` 与上游逐字节一致；TS 探针零硬编码假字段。
- 5 项变异锚点唯一、逻辑有效且非崩溃式击杀。
- 全量 21 个文件均为 LF、零 `.rs`、零禁用 token。

## 非阻塞观察（留待后续或已登记 `[gaps]`）
- `koffi_com_ffi`（`readUtf16`/`guidBytes`/DPI/COM vtable/`keybd_event`/`EnumThreadWindows`/`PostMessageW`）、`child_process_spawn`、`child_ipc_entrypoint`、`close_retry_timer`（`setInterval`/强制终止预算）、`host_runner_seam` 及 `native_picker_subclass`（`instanceof NativeDirectoryPicker`）均已在对应 `.toml` `[gaps]` 中如实登记。
- `win32_dialog.at` 的 `wd_settle` 未调用 `signal.removeEventListener('abort', onAbort)`，`wd_post_close` 对省略的 `closeThreadWindows` 静默无操作且未 `.catch()`，`CLOSE_RETRY_MS`/`CLOSE_MAX_ATTEMPTS` 为 `pub const`；`case_1` 未覆盖 COM 失败路径异常；`native_picker.at` 的 `output_path` 对非 ASCII 路径需关注字节/字符索引差异。
- `native_command` 保留在 `pac.at` / `dsh.lock` 中以维持上游 manifest 一致性，当前纯 Auto 路径未直接调用。
