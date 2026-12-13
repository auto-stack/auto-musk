# PLAN-008 交付报告 · CosmoKit `types.ts` 的类型判定与 `Binary`

> 2026-12-14。[归档 Plan](../plans/archived/008-dsh-cosmokit-binary.md) · [独立复审](../reviews/008-dsh-cosmokit-binary.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md) · [符号映射](../../upstream/maps/vendor/cosmokit/src/types.toml)

## 交付范围

- **纯 Auto 原生模块（部分切片：lines 1–101）**：[`vendor/cosmokit/src/types.at`](../../vendor/cosmokit/src/types.at) 与扩展的 [`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at)，全程 **零手写 Rust/FFI 代码**（无 `use.rs` / `extern "C"`），逐分支镜像 `9c2670d3bce5275e0d1610272958121af87787bb:vendor/cosmokit/src/types.ts` lines 1–101（`clone`/`deepEqual` 留归 PLAN-009）：
  - `misc.at` 扩展：新增 `OBJ_ARRAY_BUFFER`（3）..`OBJ_URL`（7）、`sym_to_string_tag()`、`JsVal.of_array_buffer` / `of_shared_array_buffer` / `of_view` / `of_cross_realm_date` / `of_regexp` / `of_url` 与 `to_string_tag()` / `slice_bytes()` / `buffer_bytes()`，保持对 `003`–`005` 100% 向后兼容；
  - `is(type, value)` 与单参谓词工厂（因 `is` 为 Auto 保留字映射为 `is_type` / `is_pred`）：严格按上游顺序判断全局构造器 `instanceof` 与 `Object.prototype.toString.call(value).slice(8, -1)` 标签回退，覆盖跨上下文 `Date`、`Symbol.toStringTag` 覆写、`RegExp`、`URL`、`Array`、`null`-prototype 对象，以及假值原语 `is('Boolean', false) === true` / `is('Number', 0) === true` / `is('String', '') === true`；
  - `Binary.is`（映射为 `Binary.is_binary`）、`Binary.is_source`、`Binary.from_source`：区分纯 `ArrayBuffer`/`SharedArrayBuffer` 与 `ArrayBufferView`（如 `Uint8Array`/`DataView`/`Buffer`）；`from_source` 按 `[byteOffset, byteOffset + byteLength)` 从共享/普通底层切片拷贝并保留底层种类，非视图原缓冲区保持同一引用身份（`same_ref`）；
  - `to_base64` / `from_base64` / `to_hex` / `from_hex` 及 4 个废弃别名（`array_buffer_to_base64`、`base64_to_array_buffer`、`array_buffer_to_hex`、`hex_to_array_buffer`）：通过 `*_with_env(..., has_buffer)` 同时对齐 Node `Buffer` 路径（`fromBase64` 容错解为 `ArrayBuffer`、`fromHex` 遇非法 hex 对提前截断为 `ArrayBuffer`）与无 `Buffer` 回退路径（`fromBase64` 严格 `atob` 校验并抛出 `InvalidCharacterError`、返回 `Uint8Array`；`fromHex` 去奇数尾并按 `parseInt(pair, 16)` 解析为 `ArrayBuffer`）。
- **消费者、分段映射与验证基建**：
  - [`vendor/cosmokit/tests/binary_consumer.at`](../../vendor/cosmokit/tests/binary_consumer.at)：镜像 `vendor/schemastery/src/index.ts:616–645`（`Schema.arrayBuffer` 准入与编解码）；
  - [`vendor/cosmokit/tests/binary.spec.at`](../../vendor/cosmokit/tests/binary.spec.at) 与 [`tools/dsh/probes/cosmokit-binary.ts`](../../tools/dsh/probes/cosmokit-binary.ts)：4 组 `TRACE|` 对照用例（覆盖 `is`/`is_pred`、跨上下文 `vm.runInNewContext('new Date(1000)')`、`SharedArrayBuffer` 视图切片、动态 `globalThis.Buffer = undefined` 回退与 Schemastery 消费者）；
  - [`tools/dsh/probes/cosmokit-binary-types.ts`](../../tools/dsh/probes/cosmokit-binary-types.ts)：`tsc --noEmit --strict` 正反类型探针；
  - [`tools/dsh/verify.py`](../../tools/dsh/verify.py)：新增分段映射 `[plans."<id>"]` 与按 `plan` 过滤支持并注册 `PLAN_SPECS["008"]`（`depends_on = ["003", "004"]`）；[`upstream/dsh.lock`](../../upstream/dsh.lock) 登记 `[leaves."008"]`；[`upstream/maps/vendor/cosmokit/src/types.toml`](../../upstream/maps/vendor/cosmokit/src/types.toml) 保持顶层 `status = "partial"`、`[plans."008"] status = "ported"`；[`tests/test_dsh_008_cosmokit_binary.py`](../../tests/test_dsh_008_cosmokit_binary.py) 含 7 项测试（含 3 项 `V-04` 必测变体负控）。

## 上游 `auto-lang` 修复与语言边界

- **前置修复落地**：`is_pred` 返回捕获借用 `Str` 形参的 `move` 闭包暴露 `ace-a2x-rust/src/lower_coll.rs` 两处通用缺口：`CreateClosure` 对 `CaptureMode::Move` 捕获 `Ty::Str | Ty::StrOwned` 未通过 `a2x_str_to_owned`/`a2x_str_clone` + `.as_str()` 转为闭包的 `FnMut` 私有持有；`CallClosure` 对期望 `Ty::StrOwned` 的实参未提升字面量或借用 `str` 视图。已在 `D:/autostack/auto-lang` `master` 落地 commit `35384d801107f9e03797cfd821ad77ee62495df4`（`fix(a2x-rust): promote/move Str captures in move closures and CallClosure`），新增回归 `crates/a2x-rust/tests/dsh_008_closure_move_str.rs`，全量 `ace-a2x-rust` 通过后重编 `D:/autostack/auto-man/target/debug/auto.exe`。
- **关键字避让**：Auto 语法将 `is` 保留为模式匹配关键字（`source.unsupported keyword is cannot be used as a name`），`types.at` 显式映射 `is -> is_type`/`is_pred` 与 `Binary.is -> Binary.is_binary`，并在 `types.toml` 登记反查。
- **独立复审非阻塞注记（S4）**：F-1（Node `Buffer.from(..., 'base64')` 亦接受 `-`/`_` base64url 与前导空格 `' a'` 在 `parseInt(' a', 16)` 下为 `10`）、F-2（双分支通过 `*_with_env` 参数化）、F-3（报告链接在 T-06 补齐）。

## 提交记录（`plan-008-dev`）

| 提交 | 内容 |
|---|---|
| `9c4dd37` | `feat(dsh-008)`: `types.at`、`misc.at` 缓冲区/标签扩展、`binary_consumer.at`、`binary.spec.at`、TS 运行与类型探针、`dsh.lock` / 分段 `types.toml`、`verify.py`、`test_dsh_008_cosmokit_binary.py`、`SD-01` 与 Plan 状态（12 files, +1731/-12） |
| 后续文档提交 | `T-05` 独立复审报告（`docs/reviews/008-dsh-cosmokit-binary.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/008-dsh-cosmokit-binary.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 重载、标签与二进制准入 | 达成 | `is('Date')` 闭包、`is('Date', undefined) == false`、跨上下文 `Date`、`Symbol.toStringTag`、`RegExp`、`URL`、`null`-proto 对象、假值原语、以及 `Binary.is(view) == false` / `isSource(view) == true` 与 RC 一致 |
| AC-02 身份、视图切片与双分支编解码 | 达成 | 非零偏移 `Uint8Array` / `DataView` / `SharedArrayBuffer` 视图切片隔离与底层引用保留；Node `Buffer` 与 `globalThis.Buffer = undefined` 回退路径的返回容器（`ArrayBuffer` vs `Uint8Array`）、错误（`InvalidCharacterError`）与 `ff1z22` / `abc` 边界全同 |
| AC-03 别名、消费者与分段映射 | 达成 | 4 个废弃别名与 `Schema.arrayBuffer` 消费者全对齐；`types.toml` 顶层 `status = "partial"`、`[plans."008"] status = "ported"`；3 项 `V-04` 必测变体与缺依赖/删符号/错版本/篡改 blob 全被拦截 |
| AC-04 回归、SD-01 与独立复审 | 达成 | `003`–`007` `check-source` & `compare` 与 `test_dsh_001_deque.py` 8/8 全部通过；T-05 独立复审（`reviewed_commit: 9c4dd37070565e3103537415216eda0bfaca158a`）`outcome: pass`，`blocking_findings: 0`；主干 `--ff-only` 落地复验通过 |

## 实测命令

1. `python -B tools/dsh/verify.py check-source 008 --repo D:/github/deepseek-harness` -> `check-source PASS plan=008 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14`
2. `python -B tools/dsh/verify.py compare 008 --repo D:/github/deepseek-harness` -> `compare PASS plan=008 vitest=skip(probe) auto_cases=4 traces=4`（`exits.type_probe=0`、`exits.ts_driver=0`、`a2r_dispatches=1`、`legacy_dispatches=0`、`first_diff=null`）
3. `python -B -m unittest -v tests/test_dsh_008_cosmokit_binary.py` -> `Ran 7 tests ... OK`
4. `python -B tools/dsh/verify.py compare 003` / `004` / `005` / `006` / `007` + `python -B -m unittest -v tests/test_dsh_001_deque.py` -> 全部 PASS（`001` 8/8 OK）
5. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-008/auto-musk` -> `wt-guard: clean`
