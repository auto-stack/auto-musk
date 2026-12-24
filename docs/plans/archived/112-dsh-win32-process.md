# PLAN-112: `@deepseek-ai/dsh-win32-process` 进程操作与入口桶（第 2/2 片，整包闭合 7/7）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-win32-process` (`packages/subprocess/win32-process`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/process.ts`, `src/index.ts`（第 2/2 片；闭合整包 7/7，`scc_deferred_sources = []`）
- 测试文件: `tests/ordinary-process.spec.ts`, `tests/quote.spec.ts`, `tests/process.spec.ts`, `tests/process-allocation-failure.spec.ts`, `tests/process-failure-paths.spec.ts`
- 目标包: `packages/subprocess/win32-process` (`dsh_win32_process`)
- 运行时依赖: `cosmokit`, `cordis`, `dsh_error`, `dsh_lazy_require`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；Koffi/Buffer/异步轮询接缝见 `process.toml` `[gaps]`）

## 目标与验收

1. 向后兼容扩展 `koffi.at`/`ffi.at`（`free`、`alloc('uint8', count)`、`'uint8'` 缓冲切片读写、结构体解码保留 `__koffi_slot`、`is_null_ptr` 将 `__koffi_slot` 视为非空、分配/释放计数与钩子），确保 `PLAN-111` 零回归。
2. 逐字镜像 `process.ts` 全部 12 项导出与 `index.ts` 入口桶（含 `quote_arg`、`build_command_line`、稳定排序 UTF-16LE `\0\0` 环境编码、`spawn_piped_process`、`drain_pipe` Promise、`wait_for_process_exit`、`spawn_inherited_job_process`、`spawn_current_token_job_process`、`probe_current_token_job_support`、`poll_process_exit`、`is_job_empty`、`terminate_job`、`close_handle_checked`），严格保持 `GetStdHandle`/`CreateProcess*`/`SetInformationJobObject`/`AssignProcessToJobObject`/`ResumeThread` 错误码先捕获后清理顺序。
3. `check-source 112` 与 `compare 112` 全绿（Win32 Vitest `55/55`，零排除；`auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
4. `PLAN-111` 零回归（`check-source 111` 与 `compare 111` `vitest=4/4`, `first_diff=null`）。
5. `tests/test_dsh_112_win32_process.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价变异被杀）。
6. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`（`non_blocking_findings: 3`）。
