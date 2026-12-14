---
plan: PLAN-015
plan_id: PLAN-015
plan_revision: 2
stage: review
task_id: T-06
commit: b6acf2f8c0c820b573edd52671815f2b2944309f
reviewed_commit: b6acf2f8c0c820b573edd52671815f2b2944309f
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-14
---

# PLAN-015 独立复审报告 · Binary 两种解码环境与边界输入

> **复审结论**：**`outcome: pass`**（`commit: b6acf2f8c0c820b573edd52671815f2b2944309f`，`plan_revision: 2`，`blocking_findings: 0`，无阻塞项，含 2 项非阻塞提示）。

- **Plan**：[015-dsh-binary-edge.md](../plans/015-dsh-binary-edge.md)（`plan_id: PLAN-015`，`plan_revision: 2`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～05、同输入有无 Buffer 隔离环境容器类型/解码字节/`InvalidCharacterError` 独立核查）
- **Worktree**：`D:/autostack/.wt/musk-015/auto-musk`（分支 `plan-015-dev`）
- **提交范围**：`b6acf2f8c0c820b573edd52671815f2b2944309f`（`feat(dsh-015): align Binary Node Buffer and non-Buffer decoding edge cases and view isolation`，10 files changed, +776/-49）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；`vendor/cosmokit/src/types.ts` blob `0aab4420c16776750ae4c5891ec3d6c3a1a8231b`）
- **复审约束遵守**：未修改任何源码、探针、规范、映射、测试或设计文件；所有命令均针对 `D:/autostack/.wt/musk-015/auto-musk` 与 `--repo D:/github/deepseek-harness` 并使用 `python -B` 执行；`$env:TEMP` 独立编译检验在临时目录执行并在完成后清理；唯一写入文件为本复审报告 `docs/reviews/015-dsh-binary-edge.md`。

---

## 1. 提交卫生与范围核查

1. **`git -C D:/autostack/.wt/musk-015/auto-musk show --stat b6acf2f8c0c820b573edd52671815f2b2944309f`**（退出码 0）：
   - 改动限于 10 个目标文件：`docs/designs/014-native-harness.md`、`docs/plans/015-dsh-binary-edge.md`、`tests/test_dsh_008_cosmokit_binary.py`、`tests/test_dsh_011_verify_contract.py`、`tests/test_dsh_015_binary_edge.py`、`tools/dsh/probes/cosmokit-binary.ts`、`upstream/maps/vendor/cosmokit/src/types.toml`、`vendor/cosmokit/src/misc.at`、`vendor/cosmokit/src/types.at`、`vendor/cosmokit/tests/binary.spec.at`。
   - `git -C D:/autostack/.wt/musk-015/auto-musk status --short` 复审前输出为空（工作树干净），`HEAD` 确认为 `b6acf2f8c0c820b573edd52671815f2b2944309f`。
2. **禁止项与隔离边界扫描**：
   - 重解析点（junction / symlink）：零出现（`[]`）。
   - `use.rs`：全工作树零文件匹配。
   - `extern "C"`：`vendor/`、`tools/`、`tests/` 下 `git grep -n 'extern "C"'` 返回零匹配（纯 Auto 实现，零 FFI）。
   - `tests/test_dsh_011_verify_contract.py`：反例 `#4`（`from_base64_urlsafe` -> `"fbff"`）与 `#5`（`from_hex_fallback` -> `"0aff0f"`）已移入 `resolved_cases` 并与 RC 全同；反例 `#6`（`url_ipv6_eq`，`ts_value=True` vs `auto_value=False`）原样保留于 `expected_diffs`，留待 PLAN-016 处理。

---

## 2. 独立验证命令与原样结果

| 检查项 | 命令 | 退出码 | 实测输出摘要 |
|---|---|---|---|
| `check-source 008` | `python -B D:/autostack/.wt/musk-015/auto-musk/tools/dsh/verify.py check-source 008 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-015/auto-musk` | 0 | `check-source PASS plan=008 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-008-922afttu` |
| `compare 008` | `python -B D:/autostack/.wt/musk-015/auto-musk/tools/dsh/verify.py compare 008 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-015/auto-musk` | 0 | `compare PASS plan=008 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=ab80a3b8ebe1b4cb out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-008-86v1oje7`；回执 `exits={pnpm_install:0, vitest:null, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `check-source 009` | `python -B D:/autostack/.wt/musk-015/auto-musk/tools/dsh/verify.py check-source 009 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-015/auto-musk` | 0 | `check-source PASS plan=009 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=2 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-009-4spdwwq2` |
| `compare 009` | `python -B D:/autostack/.wt/musk-015/auto-musk/tools/dsh/verify.py compare 009 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-015/auto-musk` | 0 | `compare PASS plan=009 vitest=2/2 auto_cases=4 traces=4 bin_sha256=30ecc7fc421b6b55 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-009-dr96b79m`；回执 `exits={pnpm_install:0, vitest:0, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`，`vitest_cases` 2 passed（`vitest_pending_count: 15`, `vitest_total_count: 17`），`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `check-source 010` | `python -B D:/autostack/.wt/musk-015/auto-musk/tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-015/auto-musk` | 0 | `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-010-f5rw7jvj` |
| `compare 010` | `python -B D:/autostack/.wt/musk-015/auto-musk/tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-015/auto-musk` | 0 | `compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=0fac88e0e4d01863 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-010-mj6qj8rn`；回执 `exits={pnpm_install:0, vitest:null, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `015`+`011`+`008` 单测 | `Push-Location D:/autostack/.wt/musk-015/auto-musk; python -B -m unittest -v tests/test_dsh_015_binary_edge.py tests/test_dsh_011_verify_contract.py tests/test_dsh_008_cosmokit_binary.py; Pop-Location` | 0 | `Ran 15 tests in 576.066s` — `OK`（`test_dsh_015_binary_edge.py` 4/4、`test_dsh_011_verify_contract.py` 4/4、`test_dsh_008_cosmokit_binary.py` 7/7 全通） |

---

## 3. 逐项验收复核（AC-01～AC-04 与 V-01～V-05）

### AC-01 / V-01：Base64 Node Buffer 与无 Buffer 回退路径可区分

- **`vendor/cosmokit/src/types.at`**：
  - `str_to_utf16_units(source Str)` 将非 BMP 码点（`cp >= 65536`）拆分为 UTF-16 代理对，确保与 JS 字符串索引一致。
  - `base64_digit_val_strict` 仅接受 `A-Za-z0-9+/`；`base64_digit_val_node` 在其基础上补齐 URL 安全字母 `-`（62）与 `_`（63）。
  - `decode_base64_node_tolerant` 按 `units.get(i) % 256` 截断为 Latin-1 低字节，遇 `=`（`61`，含 `'😀'` 高代理 `0xD83D % 256 == 61`）即停，忽略其余非字母字符；`Binary.from_base64_with_env(..., true)` 返回 `ArrayBuffer`。
  - `decode_base64_atob_strict` 按 WHATWG forgiving-base64 仅剥离 ASCII 空白（9/10/12/13/32），对 `u > 255`、剥离后长度余 1、或剩余字符不在 `base64_digit_val_strict` 内（含 `-`、`_`、`!`、内嵌 `=`）抛出 `"InvalidCharacterError: The string to be decoded is not correctly encoded."`；`Binary.from_base64_with_env(..., false)` 返回 `Uint8Array`（`JsVal.of_view("Uint8Array", backing, 0, bl)`）。
- **`test_dsh_015_binary_edge.py::test_v01`**：与独立进程跑通的冻结 RC TS（有 Buffer 与 `(globalThis as any).Buffer = undefined` 两进程）逐项比对全部一致（`-_8= -> [ArrayBuffer, fbff]` vs `ERR InvalidCharacterError`、`____ -> [ArrayBuffer, ffffff]` vs `ERR InvalidCharacterError`、`AQI= -> [ArrayBuffer, 0102]` vs `[Uint8Array, 0102]`）。

### AC-02 / V-02 & V-03：Hex 双环境 `parseInt` 语义、全量字节与视图篡改隔离

- **`decode_hex_node` vs `decode_hex_fallback`（`types.at`）**：
  - `decode_hex_node` 按 UTF-16 单元读取相邻两码元，任一不是 hex 数字即停止（`'ff1z22' -> ff`、`' a-1+f' -> ""`）。
  - `decode_hex_fallback` 裁掉末尾奇数 UTF-16 单元（`units.len() - (units.len() % 2)`），随后逐对调用 `parse_hex_pair_u8(u0, u1)`：覆盖全部 ECMAScript `WhiteSpace`/`LineTerminator`（`is_es_whitespace`：9..13, 32, 160, 5760, 8192..8202, 8232, 8233, 8239, 8287, 12288, 65279）、`+`/`-` 号、`0x`/`0X` 归零、首字符前缀（`'ff1z22' -> ff0122`、`' a-1+f' -> 0aff0f`、`'-1' -> ff`、`'-f' -> f1`、`'+f' -> 0f`、`'f-1' -> 0f`、`'1-f' -> 01`），与 `Uint8Array.from(buffer).buffer` 一致返回 `ArrayBuffer`。
- **视图隔离与 `is` 重载（`misc.at` + `types.at` + `binary.spec.at`）**：
  - `misc.at` 新增 `buffer_set_byte(idx int, b int)`（对视图递归换算 `view_byte_offset() + idx` 写入 `view_backing()`），验证 `Binary.from_source(sub)`（`Uint8Array`/`DataView` 子视图）与 `Binary.from_source(sab_view)` 切片后修改底层 `AB`/`SAB` 不影响已切片副本（如 `0c0d0e0f10111213` 在 `ab[13]=200` 后保持不变），而 `Binary.from_source(ab)` / `Binary.from_source(sab)` 保持原容器同一引用（`same_ab=true`、`same_sab=true`）。
  - 0～255 全量字节 `arrayBufferToBase64`/`base64ToArrayBuffer`/`arrayBufferToHex`/`hexToArrayBuffer` 往返在有/无 Buffer 环境下均与 RC 全同，`is_pred("Number")(undefined)` 与 `is_type("Undefined", undefined)` 行为一致。
  - `case_4_schemastery_arraybuffer_consumer` 覆盖外部消费者 `Schema.arrayBuffer` 对 `isSource`/`fromSource`/`fromBase64`/`fromHex`/`toBase64`/`toHex` 的调用契约。

### AC-03 / V-04：负控独立检出

- `tests/test_dsh_015_binary_edge.py::test_v04_negative_controls_urlsafe_env_merge_and_view_enlarge` 对 3 项人工退化突变均触发 `compare 008` 非零退出并在 `stderr` 报 `divergence`：
  1. `revert-urlsafe-base64`（将 `base64_digit_val_node` 回退为 `base64_digit_val_strict`）
  2. `merge-fallback-into-node-env`（合并 `from_hex_with_env` 两环境至 `decode_hex_node`）
  3. `enlarge-subview-from-source`（让 `from_source` 对视图直接返回 `view_backing()`）
- `tests/test_dsh_008_cosmokit_binary.py` 同步更新 `binary-from-hex-mishandles-invalid-pair` 负控匹配字符串，全部 7 项测试（含 4 项来源篡改与 3 项 Auto 突变）均通过。

### AC-04 / V-05 & SD-01：全量回归与规范增量

- `008`、`009`、`010` 三组 `check-source` 与 `compare`（含 `009` 的 `vitest=2/2`）全部退出码 0，`proof.engine == "a2r"`、`a2r_dispatches == 1`、`legacy_dispatches == 0`、`first_diff == null`。
- `docs/designs/014-native-harness.md` §2.1 第 45 行已按 SD-01 更新，登记 `PLAN-015` 的双环境实测与反例 `#4`～`#5` 闭合。
- `upstream/maps/vendor/cosmokit/src/types.toml` 已更新 `Binary.fromBase64`、`Binary.fromHex` 与 `case_1`～`case_3` 的 `PLAN-015` 语义说明。

---

## 4. `$env:TEMP` 独立双环境同输入对照实测

在 `$env:TEMP` 新建独立 Auto 包（`auto.exe rust src/main.at` + `rustc --edition 2021`；A2R proof：`{"schema": "auto.plan982.rust.proof/1", "engine": "a2r", "a2r_dispatches": 1, "legacy_dispatches": 0}`）并与两个相互隔离的 Node `--experimental-transform-types` 进程（有 Buffer 进程与入口首行 `(globalThis as any).Buffer = undefined` 的无 Buffer 进程）对 **完全相同的 15 组 Base64 与 24 组 Hex 输入**同时运行，验证结果 `ADHOC_MATCH=True`（两端全部逐项全同，实验后临时目录已清理）：

- **Base64 15 组**（`""`, `"AQI="`, `"AQI"`, `"-_8="`, `"____"`, `"+/8="`, `"////"`, `" A\tQ\r\nI\f= "`, `"AQ=A"`, `"AQI=extra"`, `"A"`, `"!!!"`, `"😀AQI="`, `"AQ😀I="`, `"---___"`）：
  - 有 Buffer 全部返回 `ArrayBuffer`（如 `"-_8=" -> ["OK", "ArrayBuffer", "fbff"]`、`"____" -> ["OK", "ArrayBuffer", "ffffff"]`、`"😀AQI=" -> ["OK", "ArrayBuffer", ""]`、`"AQ😀I=" -> ["OK", "ArrayBuffer", "01"]`、`"---___" -> ["OK", "ArrayBuffer", "fbefbfff"]`）。
  - 无 Buffer 对合法标准字母表输入全部返回 `Uint8Array`（如 `"" -> ["OK", "Uint8Array", ""]`、`"AQI=" -> ["OK", "Uint8Array", "0102"]`、`" A\tQ\r\nI\f= " -> ["OK", "Uint8Array", "0102"]`），对其余 9 项非法/URL 安全/`u > 255`/错位填充输入全部抛出含 `InvalidCharacterError` 的异常（`["ERR", "InvalidCharacterError", ""]`）。
- **Hex 24 组**（`""`, `"000fff"`, `"ff1z22"`, `"abc"`, `" a-1+f"`, `"0x10"`, `"0X10"`, `"-f"`, `"+f"`, `"-1"`, `"f-1"`, `"1-f"`, `"\u00a0f"`, `"\ufeffa"`, `"\u2028f"`, `"\u3000a"`, `"a😀b"`, `"😀a"`, `"00😀ff"`, `"zz"`, `"-0"`, `"  "`, `"++"`, `"--"`）：
  - 有/无 Buffer 均返回 `ArrayBuffer`，21 组存在环境分歧的输入（如 `"ff1z22" -> "ff"` vs `"ff0122"`、`" a-1+f" -> ""` vs `"0aff0f"`、`"0x10" -> ""` vs `"0010"`、`"-f" -> ""` vs `"f1"`、`"\u2028f" -> ""` vs `"0f"`、`"\u3000a" -> ""` vs `"0a"`、`"00😀ff" -> "00"` vs `"0000ff"`）均与各自 RC Node 进程完全一致。

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **`test_dsh_015_binary_edge.py` `run_fb` 错误字符串断言**：[test_dsh_015_binary_edge.py](../../tests/test_dsh_015_binary_edge.py#L162-L169) 的 `catch e` 分支打印字面量 `"FB|ERR|InvalidCharacterError|"` 而未读取 `e` 本身；本次 `$env:TEMP` 独立复审已直接打印并核实 `InvalidCharacterError` 存在于捕获的异常消息中（确认 `types.at` 实际抛出内容无误）。
2. **`str_to_utf16_units` 与孤立代理项边界**：[types.at](../../vendor/cosmokit/src/types.at#L117-L133) 基于有效 UTF-8 `Str` 的 Unicode 标量值拆分为 UTF-16 代理对；Auto `Str` 本身不承载孤立 UTF-16 代理码元（仅合法非 BMP 码点会生成成对代理单元），在当前纯 Auto 字符串模型下属已知语义边界。
