# PLAN-111 独立复审 · `@deepseek-ai/dsh-win32-process` ABI/FFI/Control-Stdio（第 1/2 片，5/7）

## R1 复审（PASS）

- **被审提交**: `6f5a8c8c1d76ae4a68b44280dc6bd4528cc038d9`（parent `5ae53e7dc84d3f983ed6cb43cd3732744b95388d`）
- **复审子代理**: `fb2ab6e7-f420-49d6-8bab-383189101e1f`
- **结论**: `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 4`）
- **核查要点**:
  1. 工作树 `D:/autostack/.wt/musk-111/auto-musk` 干净；全部 17 个新增/修改文件均为 LF-only（`cr=0`）；`packages/subprocess/win32-process/` 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包导入均经 `.index` 桶。
  2. 5 份源码（`abi.at`, `errors.at`, `koffi.at`, `ffi.at`, `control_stdio.at`）逐一核对固定上游 `9c2670d3bce5275e0d1610272958121af87787bb`：25 项常量一致、`Win32Error` 消息格式与 `HarnessError` 品牌一致、x64 对齐计算 `104`/`24` 一致、全部 21 项绑定签名与合并语义一致、64 位小端句柄与非管道 fd-7 拒绝一致，`koffi.toml`/`ffi.toml` `[gaps]` 如实记录原生 FFI 接缝边界。
  3. `upstream/dsh.lock` `[leaves."111"]` 全部 7 个 blob 哈希与上游 `git rev-parse` 完全一致，`scc_deferred_sources` 准确列出 `process.ts` 与 `index.ts`；5 项变异锚点唯一且非等价。
  4. 独立验证运行结果：
     - `check-source 111`: `PASS`（`commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=45`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-111-myi56j0v`）
     - `compare 111`: `PASS`（`vitest=4/4`, `pending=0`, `total=4`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `a2r_dispatches=1`, `legacy_dispatches=0`, `bin_sha256=ac3dfd572a0a972c`, 全部 8 个步骤 exit `0`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-111-kgm54iaa`）
     - `source_hashes` 与 `source-check.json` 完全一致；`auto-traces.jsonl` 与 `ts-traces.jsonl` 均为 `2880` 字节逐字节一致。
- **非阻塞问题**:
  1. `packages/subprocess/win32-process/src/errors.at:107-111`：`make_win32_error_js` 将 `name`/`code`/`api`/`win32Code` 设为 `enumerable=false`（JS `Win32Error` 中这 4 项为可枚举，仅 `message`/`stack` 不可枚举）。
  2. `packages/subprocess/win32-process/src/errors.at:55-67`：`w32_detail_to_str` 对 `TAG_OBJECT` 返回 `""` 而非 `"[object Object]"`。
  3. `packages/subprocess/win32-process/src/koffi.at:358,397`：`uint32` 槽位 `encode`/`decode` 未对负数或 `>0xFFFFFFFF` 做无符号 32 位回绕（`>>> 0`）。
  4. `packages/subprocess/win32-process/src/ffi.at:459-478`：`ffi_is_ws` 仅覆盖 ASCII 空白字符；`ffi_trim_str` 与 `ffi_buf_dispatch` `"write"` 假定 ASCII 字符与码元对齐（本地化非 ASCII `FormatMessageW` 字符串可能有差异）。
