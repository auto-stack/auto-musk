# PLAN-046 独立复审报告 · `@deepseek-ai/dsh-llm` 底座叶子与校验策略

- 计划：[PLAN-046](../plans/archived/046-dsh-llm-foundation.md)
- 冻结上游：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- 基线分支：`plan-046-dev`（基点 `main` @ `90f2382988422117e6148277ad3287133fef042b`）

## Round 1 独立复审（`bf17325e086809d37f54f2d2acff0ee95f843950`）

- 复审会话：`6d4fc8ae-40fd-46db-a8e7-cee453331f2`
- 结论：`VERDICT: FAIL`（`blocking_findings: 3`，`non_blocking_findings: 4`）
- 阻断项：
  1. `packages/llm/llm/tests/llm_foundation.spec.at:462` 硬编码 `getterInvoked: false`，未真实计量 accessor 调用次数。
  2. `packages/llm/llm/src/retry_policy.at:313, 325, 364` 将合法安全整数 `maxRetries`（`2147483648..9007199254740991`）静默截断为 `int`（`i32`）。
  3. `tools/dsh/verify.py:1691-1747` 在 `PLAN_SPECS["046"]` 关闭 `ts_typeprobe_exact_optional` 但未记录原因。
- 非阻断项（已顺带修复第 2 项）：
  1. `__hostile_to_primitive` 哨兵（`vendor/cosmokit` 暂缺 `Symbol.toPrimitive` 强制转换语义）。
  2. `types.at` 中 `ToolAdditionBlock` / `ToolRemovalBlock` 字段未与 RC5 `toolName` 对齐。
  3. `attribution.at` 在 `mode == 0` 下无宿主 OS env 回退。
  4. `validate_policy_keys` / `validate_backoff_keys` 使用 `own_keys()` 而非仅可枚举键。

## 整改提交（`4f86da46c4908a49ea1637781d1d2b2bad05532d`）

1. 在 `vendor/cosmokit/src/index.at` 增量重导 `misc.accessor_call_count` 并登记至 `upstream/maps/vendor/cosmokit/src/index.toml` `[auto_only_helpers].misc`；在 `llm_foundation.spec.at` 中真实计算 `var getter_invoked = (accessor_call_count(gid_failure) + accessor_call_count(gid_code)) > 0`。
2. `retry_policy.at` 改用 `max_retries_f64 f64` + `num_js_val(max_retries_f64)`（及 `ResolvedNormalRetryPolicy.max_retries f64`），并在双端探针新增 `maxSafeRetries`（`9007199254740991`）边界测试。
3. 在 `tools/dsh/verify.py`（保持 0 CRLF）与 `docs/plans/046-dsh-llm-foundation.md` 明确记录 `ts_typeprobe_exact_optional=False` 原因及已知边界。
4. 在 `packages/llm/llm/src/types.at` 将 `ToolAdditionBlock` 与 `ToolRemovalBlock` 对齐为 `pub tool_name Str`。

## Round 2 独立复审（`4f86da46c4908a49ea1637781d1d2b2bad05532d`）

- 复审会话：`324a4cd2-00ca-455c-b4e0-455f6b6047a4`
- 结论：**`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 0`）
- 复核命令与结果：
  - `check-source 010`: `PASS`（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41`）
  - `check-source 046`: `PASS`（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=85`）
  - `compare 046`: `PASS`（`vitest=50/50 pending=0 auto_cases=4 traces=8 first_diff=null proof.engine="a2r" a2r_dispatches=1 legacy_dispatches=0 bin_sha256=e4d0bca695c3d746`）
  - 双端轨迹核验：`getterInvoked == false`（`bool`）、`maxSafeRetries == 9007199254740991`（`int`）双端完全一致。
  - 纯 Auto 检查：0 `.rs`、0 `use.rs`、0 `extern "C"`、0 `unsafe `、桶外导入 0 违规、`verify.py` 0 CRLF、`PLAN_SPECS["045"].ts_typeprobe_exact_optional=True` 保留。
