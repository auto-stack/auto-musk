# PLAN-111 交付报告 · `@deepseek-ai/dsh-win32-process` ABI/FFI/Control-Stdio（第 1/2 片，5/7）

- **状态**: 已完成并通过独立只读复审（`VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 4`）
- **提交**: `6f5a8c8`（功能与验证套件，17 个文件，+3004）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/subprocess/win32-process/src/{abi,errors,koffi,ffi,control-stdio}.ts`（5/7；`scc_deferred_sources = ["packages/subprocess/win32-process/src/process.ts", "packages/subprocess/win32-process/src/index.ts"]` 推迟至 `PLAN-112`）
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；Koffi/Win32 原生 FFI 接缝见 `koffi.toml`/`ffi.toml` `[gaps]`）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 111` | `PASS`（`manifests=397`, `vendor=9`, `symbols=45`, `peer_checks=4`, `scc_deferred_sources=["process.ts", "index.ts"]`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-111-myi56j0v`） |
| `compare 111` | `PASS`（Vitest `4/4` / `pending=0` / `total=4`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `a2r_dispatches=1`, `legacy_dispatches=0`, `bin_sha256=ac3dfd572a0a972c`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-111-kgm54iaa`） |
| `test_dsh_111_win32_process_abi.py` + `011` | `7/7 OK`（`Ran 7 tests in 1043.846s -> OK`，2 负例 + 5/5 非等价变异被杀） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 4`（子代理 `fb2ab6e7-f420-49d6-8bab-383189101e1f`） |

## 关键实现细节

- `INFINITE = 0xFFFFFFFF` 超出 Auto 有符号 32 位整数字面量范围，使用 `pub const INFINITE f64 = 4294967295.0d` 并经 `infinite_js()` 返回 `JsVal.of_float(INFINITE)`。
- Auto 中 `f64` 字面量需 `d` 后缀（`0.0d`），且 `ext` 为保留关键字。
- `control_stdio.at` 使用十进制任意精度 `divmod 256` 编码 64 位无符号小端句柄，确保 `0x1122334455667788` 等高位地址无 `f64` 53 位精度损失。
- `koffi.at` 经 `@deepseek-ai/dsh-lazy-require` 的 `create_lazy_require("koffi", ...)` 注册纯 Auto 宿主接缝，如实在 `koffi.toml`/`ffi.toml` `[gaps]` 记录原生 FFI 边界。
