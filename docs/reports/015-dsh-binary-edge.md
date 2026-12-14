# PLAN-015 交付报告 · Binary 两种解码环境与边界输入

> 2026-12-14。[归档 Plan](../plans/archived/015-dsh-binary-edge.md) · [独立复审](../reviews/015-dsh-binary-edge.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-next) · [types 映射](../../upstream/maps/vendor/cosmokit/src/types.toml)

## 交付范围

- **Base64 Node Buffer 与无 Buffer（WHATWG `atob`）双环境严格分流（[`vendor/cosmokit/src/types.at`](../../vendor/cosmokit/src/types.at)）**：
  - 拆分 `base64_digit_val_strict`（仅标准 `A-Za-z0-9+/`）与 `base64_digit_val_node`（额外支持 URL 安全 `-` -> 62 与 `_` -> 63），并统一通过 `str_to_utf16_units` 将非 BMP 标量拆成 UTF-16 代理对码元。
  - `decode_base64_node_tolerant` 对 UTF-16 码元按 Latin-1 低字节 `u % 256` 映射并在首个 `=`（`61`，含高代理 `'😀'` `0xD83D % 256 == 61`）停止、`from_base64_with_env(..., true)` 返回 `ArrayBuffer`，还原 `"-_8=" -> "fbff"`、`"____" -> "ffffff"`、`"---___" -> "fbefbfff"`、`"ab!cd" -> "69b71d"`、`"😀AQI=" -> ""`、`"AQ😀I=" -> "01"`。
  - `decode_base64_atob_strict` 在 UTF-16 码元层按 WHATWG forgiving-base64 仅剥离 `9/10/12/13/32` ASCII 空白，遇到 `u > 255`、剥离后余 1、或非严格字母字符（包括 `-`、`_`、`!`、内嵌 `=`）时按 `"InvalidCharacterError: The string to be decoded is not correctly encoded."` 拒绝，合法输入返回 `Uint8Array`（`+/8= -> fbff`、`AQI= -> 0102`）。
- **Hex Node Buffer 与无 Buffer（`parseInt(pair, 16)`）双环境恢复（[`vendor/cosmokit/src/types.at`](../../vendor/cosmokit/src/types.at)）**：
  - `decode_hex_node` 按 UTF-16 码元配对并在首个非法码元处停止，返回 `ArrayBuffer`（`'ff1z22' -> "ff"`、`' a-1+f' -> ""`、`'-f' -> ""`、`'-1' -> ""`）。
  - `decode_hex_fallback` 先按 UTF-16 长度裁剪末尾奇数单元，再通过 `is_es_whitespace` 与 `parse_hex_pair_u8` 逐对执行 ECMAScript `parseInt(pair, 16)` 规则（覆盖 `9..13/32/160/5760/8192..8202/8232/8233/8239/8287/12288/65279` 空白、`+`/`-` 正负号、`0x`/`0X` 归零、首字符合法前缀与 `Uint8` 回绕），返回 `ArrayBuffer`（`' a-1+f' -> "0aff0f"`、`'ff1z22' -> "ff0122"`、`'0x10' -> "0010"`、`'-f' -> "f1"`、`'-1' -> "ff"`、`'f-1' -> "0f"`、`'1-f' -> "01"`、`'a😀b' -> "0a00"`、`'00😀ff' -> "0000ff"`）。
- **底层缓冲区修改隔离与审计反例闭合（[`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at) / [`tests/test_dsh_011_verify_contract.py`](../../tests/test_dsh_011_verify_contract.py)）**：
  - `JsVal` 新增 `buffer_set_byte(idx, b)`，验证 `Binary.from_source(sub)` 与 `Binary.from_source(sab_view)` 返回副本不受原 `ArrayBuffer` / `SharedArrayBuffer` 后续就地修改影响，同时保留直接传入 `ArrayBuffer` / `SharedArrayBuffer` 的引用同一性。
  - [`tools/dsh/probes/cosmokit-binary.ts`](../../tools/dsh/probes/cosmokit-binary.ts) 与 [`vendor/cosmokit/tests/binary.spec.at`](../../vendor/cosmokit/tests/binary.spec.at) 同步补全 `is('Undefined', undefined)`、`is_pred` 空值、切片突变隔离及双环境 Base64/Hex 边界；[`tests/test_dsh_011_verify_contract.py`](../../tests/test_dsh_011_verify_contract.py) 闭合第 4、5 项审计反例（现已闭合 6/7，仅余第 6 项 `url_ipv6_eq` 交 `PLAN-016`）。
  - [`tests/test_dsh_015_binary_edge.py`](../../tests/test_dsh_015_binary_edge.py) 4 项正反测试覆及 `V-01`–`V-04`（含 0～255 全字节往返、孤立 Node 进程有无 Buffer 隔离及 3 项负控）。

## 提交记录（`plan-015-dev`）

| 提交 | 内容 |
|---|---|
| `b6acf2f` | `feat(dsh-015): align Binary Node Buffer and non-Buffer decoding edge cases and view isolation`（10 files, +776/-49：`types.at`、`misc.at`、`binary.spec.at`、`cosmokit-binary.ts`、`types.toml`、`test_dsh_008`、`test_dsh_011`、`test_dsh_015`、`014-native-harness.md` SD-01 及 Plan r2） |
| 后续文档提交 | `T-06` 独立复审（`docs/reviews/015-dsh-binary-edge.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/015-dsh-binary-edge.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 Node 与回退路径可区分 | 达成 | 隔离 `Buffer` 与无 `Buffer` 两进程对照 `-_8=`/`____`/`+/8=`/`AQI=` 等 14 组 Base64 输入：Node 均返回 `ArrayBuffer` 且 URL-safe 得 `fbff`/`ffffff`；无 `Buffer` 对合法输入返回 `Uint8Array`，对 `-_8=`/`____`/`AQ=A`/`AQI=extra`/`A`/`!!!`/`😀AQI=` 均抛 `InvalidCharacterError` |
| AC-02 真实字节与缓冲区身份 | 达成 | 17 组 Hex 边界输入双环境字节与 `ArrayBuffer` 返回全同（`' a-1+f'->0aff0f` vs `""`、`'ff1z22'->ff0122` vs `ff`）；0～255 全字节往返、非零 `byteOffset` 视图裁剪、`ab`/`sab` 底层突变隔离及同一引用身份全部全同；闭合第 4、5 项审计反例 |
| AC-03 调用者与退化变体可复验 | 达成 | `case_4_schemastery_arraybuffer_consumer`、4 个弃用别名与 `is` 1/2 参对照全同；回退 `-`/`_` 映射、合并 Hex/Base64 双环境分支与扩大子视图至全backing 3 项负控全部在 `compare 008` 报 `divergence` 失败 |
| AC-04 `V-05` 回归、`SD-01` 与独立复审 | 达成 | `check-source` & `compare` `008`/`009`（`vitest=2/2`）/`010` 全部 `PASS`；`unittest` `008/009/010/011/015` `Ran 26 tests in 1281.981s — OK`；`T-06` 独立复审（`b6acf2f8c0c820b573edd52671815f2b2944309f`，含 `$env:TEMP` 15 Base64 + 24 Hex 双环境同输入对照 `ADHOC_MATCH=True`）`outcome: pass`，`blocking_findings: 0`；主干 `--ff-only` 落地复验通过 |

## 实测命令

1. `python -B tools/dsh/verify.py check-source 008/009/010 --repo D:/github/deepseek-harness` & `compare 008/009/010` -> 全 `PASS`（`008`: `symbols=14, traces=4`；`009`: `symbols=2, vitest=2/2, traces=4`；`010`: `symbols=41, traces=4`；`first_diff=null`，均走 `a2r`）
2. `python -B -m unittest -v tests/test_dsh_008_cosmokit_binary.py tests/test_dsh_009_cosmokit_clone_equality.py tests/test_dsh_010_cosmokit_index.py tests/test_dsh_011_verify_contract.py tests/test_dsh_015_binary_edge.py` -> `Ran 26 tests in 1281.981s — OK`
3. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-015/auto-musk` -> `wt-guard: clean`
