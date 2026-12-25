# PLAN-116: `@deepseek-ai/dsh-llm-deepseek` 协议编解码与流转换（第 2/4 片，7/29；累计 16/29）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-llm-deepseek` (`packages/llm/llm-deepseek`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/transport.ts`, `src/messages-api.ts`, `src/request-extensions.ts`, `src/replay.ts`, `src/serialize.ts`, `src/sse.ts`, `src/translate.ts`（7/29；累计 16/29，其余 13 文件列于 `scc_deferred_sources` 推迟至 `PLAN-117`～`118`）
- 测试文件: `tests/serialize.spec.ts` (86), `tests/stream.spec.ts` (48), `tests/extensions.spec.ts` (9)
- 目标包: `packages/llm/llm-deepseek` (`dsh_llm_deepseek`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_brand`, `dsh_error`, `dsh_timeout`, `util_values`, `util_crypto`, `dsh_typert_protocol`, `dsh_llm`, `dsh_attachment`, `dsh_launch_environment`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；简化接缝见 `transport.toml`、`sse.toml`、`request-extensions.toml` `[gaps]`）

## 目标与验收

1. 逐字镜像 7 个协议与流式模块：`transport.at`、`messages_api.at`、`request_extensions.at`、`replay.at`、`serialize.at`、`sse.at`、`translate.at`。
2. `check-source 116` 与 `compare 116` 全绿（Vitest `143/143`, `pending=0`, `total=143`；`auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`，且 `case_1` step 2 实时对齐 `d_429=2500`、`id_429="req-123"`、`s_418=418`）。
3. `PLAN-115` 零回归（`check-source PASS plan=115`, `compare PASS plan=115 vitest=54/54`）。
4. `tests/test_dsh_116_llm_deepseek_protocol.py` + `tests/test_dsh_011_verify_contract.py` 全绿（2 负例 + 5/5 非等价唯一锚点变异被杀 + 4 项 `verify.py` 契约）。
5. 独立只读复审：R1 抓出 2 个阻塞项并修复为 `2c36aaf`；R2 `VERDICT: PASS`、`blocking_findings: 0`（`non_blocking_findings: 1`）。
