# PLAN-276: `@deepseek-ai/dsh-host-directory-picker-native`（整包闭合 7/7）

- **状态**: 已完成（已归档）
- **上游包**: `@deepseek-ai/dsh-host-directory-picker-native`（`packages/host/directory-picker-native`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **依赖**: `010`, `027`, `037`, `132`

## 范围（7/7）
- `src/win32-dialog-logic.ts` → `packages/host/directory-picker-native/src/win32_dialog_logic.at`
- `src/win32-dialog-bindings.ts` → `packages/host/directory-picker-native/src/win32_dialog_bindings.at`
- `src/win32-dialog-worker.ts` → `packages/host/directory-picker-native/src/win32_dialog_worker.at`
- `src/win32-dialog-host.ts` → `packages/host/directory-picker-native/src/win32_dialog_host.at`
- `src/win32-dialog.ts` → `packages/host/directory-picker-native/src/win32_dialog.at`
- `src/native-picker.ts` → `packages/host/directory-picker-native/src/native_picker.at`
- `src/index.ts` → `packages/host/directory-picker-native/src/index.at`

## 验收与结果
- `check-source 276`: PASS（`manifests=397 vendor=9 symbols=14`）
- `compare 276`: PASS（`vitest=54/54` + 1 上游 win32 `skipIf` = `55`, `auto_cases=3 traces=3 bin_sha256=c0d36feccd2bb113`）
- `unittest tests.test_dsh_276_host_directory_picker_native`: `Ran 4 tests in 1013.658s — OK`（5/5 变异严格击杀）
- 独立复审: Round-2 `VERDICT: PASS`（0 阻塞项，详见 [复审](../../reviews/276-dsh-host-directory-picker-native.md)）
