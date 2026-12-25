# PLAN-116 交付报告 · `@deepseek-ai/dsh-llm-deepseek` 协议编解码与流转换（第 2/4 片，7/29）

- **状态**: 已完成并通过独立只读复审（R1 `FAIL` -> 修复 `2c36aaf` -> R2 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 1`）
- **提交**: `feef968`（功能与验证套件，21 个文件，+3795）+ `2c36aaf`（R1 复审修复，5 个文件，+11/-23）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/llm/llm-deepseek/src/{transport,messages-api,request-extensions,replay,serialize,sse,translate}.ts`（7/29；累计 16/29，其余 13 文件推迟至 `PLAN-117`～`118`）
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；简化接缝见 `transport.toml`、`sse.toml`、`request-extensions.toml` `[gaps]`）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 116`（`2c36aaf`） | `PASS`（`manifests=397`, `vendor=9`, `symbols=14`, `peer_checks=6`, `scc_deferred_sources=13`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-116-9dzjvfa8`） |
| `compare 116`（`feef968`） | `PASS`（Vitest `143/143`, `pending=0`, `total=143`, `auto_cases=4`, `traces=8`, `bin_sha256=f14daf1c1d983650`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-116-_a78v0_w`） |
| `compare 116`（`2c36aaf`） | `PASS`（Vitest `143/143`, `pending=0`, `total=143`, `auto_cases=4`, `traces=8`, `first_diff=null`, `d_429=2500`, `id_429="req-123"`, `s_418=418`, `bin_sha256=798feabb0f41d368`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-116-ifoj8gac`） |
| `PLAN-115` 零回归 | `check-source PASS plan=115`（`symbols=43`）+ `compare PASS plan=115 vitest=54/54 auto_cases=4 traces=8 bin_sha256=06af0f99c45a5365` |
| `test_dsh_116_llm_deepseek_protocol.py` + `011` | `test_01`/`test_02`/`test_dsh_011_verify_contract`（4/4）OK；`test_03_mutations_killed` 修正 `replay_block_count_check` 后 `5/5` 全杀（`Ran 1 test in 753.334s OK`）；`2c36aaf` 重跑 `test_01` + `test_02` OK（`Ran 2 tests in 180.035s OK`） |
| 独立复审 R1 / R2 | R1 `3ce19378-7fbe-46c8-b244-12ef4970f94a` `FAIL`（2 blocking）→ R2 `8ad96860-d42c-471b-b504-8d4829fbe1a8` `PASS`（`blocking_findings: 0`, `non_blocking_findings: 1`） |

## 关键实现与复审发现

- 上游 `extensions.spec.ts` (9) + `serialize.spec.ts` (86) + `stream.spec.ts` (48) 实际共 `143/143` 通过、`0` 挂起。
- `transport.at` 修正 `JsVal.of_f64` → `JsVal.of_float`；`tools/dsh/probes/llm-deepseek-protocol-types.ts` 修正为 `./rc/packages/llm/deepseek-llm-api-extensions/src/index.ts`。
- R1 复审有效拦截了双端探针误读 `LlmError` 顶层属性（而非 `.failure`）导致的 Trace 字段静默丢失，修复后 `d_429`、`id_429`、`s_418` 在双端逐字节一致。
