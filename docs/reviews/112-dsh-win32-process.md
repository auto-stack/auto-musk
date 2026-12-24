# PLAN-112 独立复审 · `@deepseek-ai/dsh-win32-process`（第 2/2 片，整包闭合 7/7）

## R1 复审（PASS）

- **被审提交**: `be177aaf336b9a5a66aaedf0de69b947da979a48`（parent `bb67b71`）
- **复审子代理**: `983bbec3-4c70-4965-b8cd-99dc2fde74b5`
- **结论**: `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 3`）
- **核查要点**:
  1. 工作树 `D:/autostack/.wt/musk-112/auto-musk` 干净；全部 12 个新增/修改文件均为 LF-only（`cr=0`）；`packages/subprocess/win32-process/` 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包导入均经 `.index` 桶。
  2. `koffi.at`/`ffi.at` 向后兼容扩展与 `PLAN-111` 回执（`auto-musk-dsh-111-3ky_y6op`）逐项核对一致，`PLAN-111` 零回归（`vitest=4/4`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`）。
  3. `src/process.at`（1413 行，无重复块，行数来自 `pr_call_0..11`、纯 Auto Buffer 模拟及 `try/catch` 拆分辅助）全部 12 项导出与 `src/index.at` 入口桶逐字匹配固定上游 `9c2670d3bce5275e0d1610272958121af87787bb`；`process.toml` `[gaps]` 如实记录 Koffi/Buffer/异步轮询接缝。
  4. `upstream/dsh.lock` `[leaves."112"]` 全部 4 个 blob 哈希与上游 `git rev-parse` 完全一致，`scc_deferred_sources == []`；5 项变异锚点唯一且非等价。
  5. 独立验证运行结果：
     - `check-source 112`: `PASS`（`commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=23`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-112-eh3ed8ny`）
     - `compare 112`: `PASS`（`vitest=55/55`, `pending=0`, `total=55`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `a2r_dispatches=1`, `legacy_dispatches=0`, `bin_sha256=26491479e4ffe797`, 全部 8 个步骤 exit `0`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-112-fitehgi3`）
- **非阻塞问题**:
  1. `packages/subprocess/win32-process/src/process.at:1163-1165`：`pr_job_setup_body` 在 `koffi.encode(...)` 返回后才将 `cptr` 推入 `ctrl_box`；若 `encode` 抛错，`cptr` 不会被清理释放。
  2. `packages/subprocess/win32-process/src/process.at:1241-1259`：失败路径中 `free(si)`/`free(ctrl)`/恢复继承先于 `free(pi)`/`closeHandle(job)` 执行（JS `try/catch/finally` 中 `catch` 先于 `finally`），但全部资源均已释放且错误码均已在清理前捕获。
  3. `packages/subprocess/win32-process/src/process.at:587-616`：`pr_upper_ascii` 仅折叠 ASCII `a-z`，`pr_cmp_str_cp` 按码点比较而非 JS `toUpperCase()` + UTF-16 码元顺序。
