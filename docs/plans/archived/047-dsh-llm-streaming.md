# PLAN-047 · `@deepseek-ai/dsh-llm` 消息、内容块、流式聚合与紧凑流（R4-B 第 2/3 片，4 源文件）

> 对应架构：[设计 014](../designs/014-native-harness.md#r4--核心能力协议底座session-v4llm-与-agent-loop) · [移植路线](../roadmaps/native-harness.md#r4-b--llm-与会话底座)
> 前置依赖：`PLAN-010`（`cosmokit`）、`PLAN-027`（`cordis`）、`PLAN-034`（`dsh-brand`）、`PLAN-036`（`util/values`）、`PLAN-043`（`dsh-util-crypto`）、`PLAN-046`（`dsh-llm` 底座叶子）
> 冻结上游基线：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）

## 目标与范围

以零 `.rs`、零 `use.rs`、零 `extern "C"` 纯 Auto 在 `D:/autostack/.wt/musk-047/auto-musk` 交付 `@deepseek-ai/dsh-llm` 第二片（4/13 源文件，共 1559 行）：

1. `packages/llm/llm/src/message.ts` (`d96a63edb6d78d64508875ebc1cc6a1cc5a824b6`)
2. `packages/llm/llm/src/content.ts` (`b86238111819ae2f4541a6ddf3578602cbb0ae12`)
3. `packages/llm/llm/src/assembler.ts` (`917dd11e2cfc13646ef17f037f30b5c95bd00d19`)
4. `packages/llm/llm/src/assistant-stream.ts` (`7fca34c5d5bf432f7fad81bd48edfbdaf5083e83`, primary lock source)

剩余 1 份源文件 `packages/llm/llm/src/index.ts` 递延至 `PLAN-048`。同时在 `packages/llm/llm/pac.at` 增量引入 `util_crypto` 依赖（并同步更新 `PLAN_SPECS["046"].auto_pac_deps` 以保持 `compare 046` 绿灯）。

## 冻结上游规格（Vitest）

- `packages/llm/llm/tests/assistant-stream.spec.ts`
- `packages/llm/llm/tests/assembler.spec.ts`
- `packages/llm/llm/tests/content.spec.ts`
- `packages/llm/llm/tests/message.spec.ts`
- `packages/llm/llm/tests/properties.spec.ts`
- 合计：**`112/112`** 通过、`0` 跳过。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 047 --repo D:/github/deepseek-harness` 通过。
2. `python -B tools/dsh/verify.py compare 047 --repo D:/github/deepseek-harness` 通过（`vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_047_llm_streaming.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. 跨期回归（`compare 046`、`compare 036`、`compare 043`、`tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1` (`clean`) 通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与已知边界说明

- `PLAN_SPECS["047"].ts_typeprobe_exact_optional = False`：`tools/dsh/probes/llm-streaming-types.ts` 传递引入 `vendor/cordis/src/{events,logger,reflect,registry}.ts` 与 `vendor/schemastery/src/index.ts`，其在 `exactOptionalPropertyTypes: true` 下产生 `TS2322` / `TS2375` / `TS2379` / `TS2412`，故与 `043`/`044`/`046` 一致保持关闭（`PLAN_SPECS["045"]` 仍保持 `True`）。
- `assistant_stream.at` 对 `texts`/`args`/`stream` 使用 `arr_len_any` / `arr_get_any` 兼容普通 `TAG_ARRAY` 与 `create_proxy` 包装的类数组对象，使 `run_first_visible_time`/`run_first_token_time` 与流级早退扫描可在纯 Auto 中真实测量 `Proxy` 读次数并触发不可达记录抛错。
