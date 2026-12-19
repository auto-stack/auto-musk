# PLAN-047 交付报告 · `@deepseek-ai/dsh-llm` 消息、内容块、流式聚合与紧凑流（第 2/3 片）

- 状态：已完成（首轮独立复审 `PASS`，`blocking_findings: 0`）
- 计划：[PLAN-047](../plans/archived/047-dsh-llm-streaming.md)
- 复审：[047 复审报告](../reviews/047-dsh-llm-streaming.md)
- 冻结上游：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- 实现提交：`9f2e5eadd200bbb8810f1f93812737d6eb458ba4`

## 交付清单

- 交付 `@deepseek-ai/dsh-llm` 第 2/3 片 4 份源文件（累计 12/13，仅余 `index.ts` 递延至 `PLAN-048`）：
  - `packages/llm/llm/src/message.at`（`CONTEXT_SUMMARY_MAX_CHARS`、`bound_context_summary`、`freeze_message`、`create_*_message`、UUIDv4 + `deep_freeze` + `clone`）
  - `packages/llm/llm/src/content.at`（全部 12 项图片/文件/工具更新投影函数、对象引用恒等性保留、`required_image_offload` base64 量化与 `project_tool_updates` 三模式重基）
  - `packages/llm/llm/src/assembler.at`（`BlockAssembler`、首次关闭胜出、忽略迟到 delta、`max-tokens` 工具调用裁剪与 replay 对齐、`interrupted_blocks`、`assert_never`）
  - `packages/llm/llm/src/assistant_stream.at`（`AssistantStreamAccumulator`、`expand_assistant_stream` 21 项非法记录校验、分类谓词、`arr_len_any`/`arr_get_any` 早退扫描、`last_assistant_stream_chunk`/`assistant_stream_chunks`/`join_assistant_stream_text`/`assemble_assistant_stream`）
- 增量依赖：`packages/llm/llm/pac.at` 新增 `dep "util_crypto"`（并同步更新 `PLAN_SPECS["046"].auto_pac_deps`）。
- 锁、映射与测试：`upstream/dsh.lock`（`[leaves."047"]` + 3 `scc_peer_sources` + 1 `scc_deferred_sources` = `index.ts`）、4 份 TOML 映射、`tools/dsh/probes/llm-streaming{,-types}.ts`、`packages/llm/llm/tests/llm_streaming.spec.at`（4 用例 × 2 步 = 8 轨迹）、`tools/dsh/verify.py` `PLAN_SPECS["047"]`（0 CRLF）、`tests/test_dsh_047_llm_streaming.py`。

## 验证摘要

- `check-source 047`：`PASS`（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=60`）
- `compare 047`：`PASS`（`vitest=112/112 pending=0 exits.type_probe=0 auto_cases=4 traces=8 first_diff=null proof.engine="a2r" legacy_dispatches=0 bin_sha256=9e19e094727f7074`）
- `unittest tests/test_dsh_047_llm_streaming.py`：`test_01` / `test_02` 全绿（`889.063s`），修复第 4 项变异目标后 `test_03`（全部 4 项语义变异负控）全绿（`608.512s`）。
- 跨期回归：`compare 046` (`50/50`), `compare 036` (`102/102`), `compare 043` (`60/60`), `unittest tests/test_dsh_011_verify_contract.py` (`4/4 OK`, `204.488s`)。
- 纯 Auto 与工作树守卫：0 `.rs`、0 `use.rs`、0 `extern "C"`、全部新 `.at` 与 `verify.py` 0 CRLF、`wt-guard.ps1` `clean`。

## 后续交接

- `PLAN-048`：`packages/llm/llm/src/index.ts`（1/13 文件，闭合 `@deepseek-ai/dsh-llm` 13/13，并纳入 `api-key.spec.ts`、`service.spec.ts`、`topology.spec.ts`）。
