# PLAN-111: `@deepseek-ai/dsh-win32-process` ABI、错误、Koffi、FFI 与控制 Stdio（第 1/2 片，5/7）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-win32-process` (`packages/subprocess/win32-process`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/abi.ts`, `src/errors.ts`, `src/koffi.ts`, `src/ffi.ts`, `src/control-stdio.ts`（5/7；`src/process.ts` 与 `src/index.ts` 推迟至 `PLAN-112`）
- 测试文件: `tests/ffi.spec.ts`
- 目标包: `packages/subprocess/win32-process` (`dsh_win32_process`)
- 运行时依赖: `cosmokit`, `cordis`, `dsh_error`, `dsh_lazy_require`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；Koffi/Win32 原生 FFI 接缝见 `koffi.toml`/`ffi.toml` `[gaps]`）

## 目标与验收

1. 逐字镜像 5 个底层模块：
   - `abi.ts`：25 项 x64 Win32 常量（`INFINITE` 以 `f64 = 4294967295.0d` 存储并经 `infinite_js()` 导出，规避有符号 32 位整数字面量溢出）。
   - `errors.ts`：`WIN32_ERROR` 与继承 `HarnessError` 的 `Win32Error`，精确保留 `detail === undefined` 与 `detail === ""` 的消息格式差异。
   - `koffi.ts`：经 `@deepseek-ai/dsh-lazy-require` 的 `create_lazy_require("koffi", ...)` 注册确定性纯 Auto Koffi 宿主接缝，真实计算 x64 C ABI 对齐与结构体大小（`DSH_STARTUPINFOW = 104`, `DSH_PROCESS_INFORMATION = 24`）。
   - `ffi.ts`：`is_null_ptr`、槽位读写、`startup_info_type`/`process_information_type` 缓存与布局断言、全部 21 项绑定与 `extend_win32_process_bindings`、`error_text` UTF-16LE 解码与裁剪、`throw_last_error`/`throw_win32`（`this_arg` 绑定 `api`）。
   - `control-stdio.ts`：CRT 描述符表编码（`count = 8`、`INVALID_HANDLE = 0xffffffffffffffff`、位标志 `FOPEN`/`FPIPE`/`FDEV`、fd-7 非管道拒收与 64 位无符号小端句柄编码）。
2. `check-source 111` 与 `compare 111` 全绿（Vitest `4/4`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
3. `tests/test_dsh_111_win32_process_abi.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价变异被杀）。
4. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`（`non_blocking_findings: 4`）。
