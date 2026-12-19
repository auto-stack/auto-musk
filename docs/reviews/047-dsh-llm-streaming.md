# PLAN-047 独立复审报告 · `@deepseek-ai/dsh-llm` 消息、内容块、流式聚合与紧凑流

- 计划：[PLAN-047](../plans/archived/047-dsh-llm-streaming.md)
- 冻结上游：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- 基线提交：`9f2e5eadd200bbb8810f1f93812737d6eb458ba4`（分支 `plan-047-dev`，基点 `main` @ `0b1efd0f160616f9bc2dea101e112ec5efd58fe0`）
- 复审会话：`1bb9216d-a71d-4533-bd76-987a2c8eea3b`

## 结论

- **`VERDICT: PASS`**
- **`blocking_findings: 0`**
- **`non_blocking_findings: 2`**

## 核验要点

- 范围：17 份变更文件严格位于 PLAN-047 范围内。
- 纯 Auto 规范：零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `A2X_RT_BUDGET`/`RUST_MIN_STACK`/`/STACK:`、跨包 `use` 全经桶导出、`JsCallable`/`JsProxyHandler` 均 `<= 2` 字段（`StreamTestCb`: 1，`CountingProxyHandler`: 2）、`verify.py` 及 5 份新 `.at` 文件均为 LF（0 CRLF）、`PLAN_SPECS["045"].ts_typeprobe_exact_optional=True` 保留、`PLAN_SPECS["047"].ts_typeprobe_exact_optional=False` 原因已登记。
- 源码语义：`message.at`、`content.at`（全部 12 函数）、`assembler.at`（`BlockAssembler` 全状态机、回放裁剪与 `interruptedBlocks`）、`assistant_stream.at`（`AssistantStreamAccumulator`、21 项非法记录校验、`arr_len_any`/`arr_get_any` 早退 `Proxy` 扫描）与 RC5 逐条一致。
- 复核命令：
  - `check-source 047`: `PASS`（`commit=9c2670d3bce5275e0d1610272958121af87787bb manifests=397 vendor=9 symbols=60`）
  - `compare 047`: `PASS`（`vitest=112/112 pending=0 exits.type_probe=0 exits.compare=0 auto_cases=4 traces=8 first_diff=null proof.engine="a2r" a2r_dispatches=1 legacy_dispatches=0 bin_sha256=41b3e26d5e7cfacd`）

## 非阻断项（后续跟进）

1. `packages/llm/llm/src/assistant_stream.at:867-869`（`assemble_assistant_stream`）：使用 `rec.has_own(JsKey.str("name"))` 而非 `name !== undefined`；对 `BlockAssembler` 与 `is_token_delta` 等价，仅在自定义 `assembler.push` 面对显式自有 `name: undefined` 属性时可见。
2. `packages/llm/llm/src/message.at:106-124`（`utf16_slice_to_str`）：若 UTF-16 代理对恰好跨越边界 118/119，会向 `char.from_codepoint` 传入孤立高代理；可在后续有需要时补孤立代理替换。
