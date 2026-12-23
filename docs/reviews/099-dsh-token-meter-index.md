# PLAN-099 独立复审 · `@deepseek-ai/dsh-token-meter` 投影与服务入口（第 2/2 片，整包闭合 12/12）

- **复审轮次**: R1（只读）
- **被审提交**: `e1d9e2b5266be3e0f5f7f017aef1fcc59ae22a03` (`e1d9e2b`)
- **分支 / 工作树**: `plan-099-dev` / `D:/autostack/.wt/musk-099/auto-musk`
- **复审子代理**: `d51e81e4-e863-4154-9eff-3c35ff054806`
- **结论**: `VERDICT: PASS`
- **阻塞问题**: `blocking_findings: 0`
- **非阻塞问题**: `non_blocking_findings: 5`

## 核查要点

1. **纯 Auto 与卫生**：12/12 `src/*.at`、`pac.at` 及双端测试零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零跨包 barrel 绕过，全部 LF-only。
2. **源码级语义对齐（对比固定提交 `9c2670d3`）**：`surface_projection.at`（shadow claim 武装/匹配/失配报错/无 claim 中性折叠）、`measurement_projection.at`（`stateVersion: 2`、`assemble_assistant_stream(...).blocks()` + `ROLE_OVERHEAD`、粘滞 `invalidSeq`）、`breakdown_projection.at`（`stateVersion: 6`、`wire.summary: false`、系统消息替换限制与末位非空系统节点保持）、`usage_projection.at`（`tokenUsage` v2 重试清槽 + `contextPressure` v5 采样早于 `deltaTokens` 与 `projectedTokens`）、`index.at`（`Config`/`inject`、4 投影注册链返回 `undefined`、`tm_session_seq_val`、`image/offload` 不可变克隆、`invalidSeq` 校验顺序、锚点复用/失配回退与 `deep_freeze(tm_deep_clone(snap))` 及全部公有重导出）全部一致。
3. **锁、映射、验证器与测试**：`upstream/dsh.lock` `[leaves."099"]`（`scc_deferred_sources = []`，全量 blob SHA 与 import 清单与 `9c2670d3` 逐位匹配）、5 份 TOML 映射、`PLAN_SPECS["099"]`（`expected_vitest_count=90`, `expected_vitest_total_count=90`, 含全部 4 个 `extra_upstream_specs`）、`test_dsh_099_token_meter_index.py`（2 负例 + 5 非等价变异锚点唯一）及 `test_dsh_011_verify_contract.py`（虚拟叶 `"099"` → `"999"`）均核验通过。
4. **收据核验**：`C:/Users/zhaop/AppData/Local/Temp/auto-musk-dsh-099-ecpxvjn_` 完整保留 8 份收据，`source-check.json`、`compare-receipt.json`（8 退出码全 `0`、`vitest=90/90`、`first_diff=null`、`auto-traces.jsonl == ts-traces.jsonl`、`binary_sha256=748bcb8378b5fde254234242dd0a336b870064949609ac212a2009ea1482fec7`、`source_hashes` 逐位一致）及 `a2r-proof.json`（`engine="a2r"`, `legacy_dispatches=0`）全部通过。

## 非阻塞问题

1. `packages/llm/token-meter/src/measurement_projection.at:51-60`：`mp_is_num` 用 `f == f` 拒绝 `NaN` 但接受 `Infinity`/`-Infinity`，而 Zod v4 `z.number()` 拒绝非有限数（JSON 序列化会转 `null`，实际 checkpoint 无影响）。
2. `packages/llm/token-meter/src/index.at:279-288`：`tm_find_offload_indexes` 对重复 `seq` 采用 first-wins，上游 `new Map(...)` 为 last-wins。
3. `packages/llm/token-meter/src/usage_projection.at:206` 与 `:277`：`up_parse_usage_state` 的 `last` 与 `up_parse_pressure_state` 的 `claim` 检查了严格键数 `len() != 3`，上游 Zod 仅对外层对象加 `.strict()`。
4. `packages/llm/token-meter/src/surface_projection.at:62`：用 `is_nullable(claim.share())` 同时视 `null`/`undefined` 为未武装，上游仅检查 `claim === undefined`。
5. `packages/llm/token-meter/tests/token_meter_core.spec.at:13-22`：沿用 `PLAN-098`（`a5f7b13`）的同包字模块导入（`dsh_token_meter.estimate.*` 等），未改为 `dsh_token_meter.index.*`（`PLAN-099` 未改动该文件）。
