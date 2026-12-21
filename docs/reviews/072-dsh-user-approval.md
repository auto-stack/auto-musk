# PLAN-072 独立复审报告 · `@deepseek-ai/dsh-user-approval`

- **复审结论**：`PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）
- **复审基线**：分支 `plan-072-dev` @ `3d5504911d50d1a968841500f6fe2c373fda1dc2`（对比 `main` @ `3e26d1c`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/interaction/user-approval/pac.at`、`src/{types,index}.at`（2/2 源文件）、`tests/user_approval.spec.at`、`upstream/dsh.lock`、`upstream/maps/packages/interaction/user-approval/src/{types,index}.toml`、`tools/dsh/probes/user-approval{,-types}.ts`、`tools/dsh/verify.py`（`PLAN_SPECS["072"]`）、`tests/test_dsh_072_user_approval.py`、`docs/plans/072-dsh-user-approval.md`
- **独立复审会话**：`0e3d14b3-0dce-4f8e-b237-a601f78f9ccb`（只读 `self` subagent）

## 复核摘要

1. **逐行语义等价（2/2 源文件 vs `9c2670d3`）**：
   - `types.at` ↔ `types.ts`：`ApprovalRequestId`、`approval_request_id`、`ApprovalOutcome`、`ApprovalRequestEvent` 并在 `index.at` 桶再导出。
   - `index.at` ↔ `index.ts`：`APPROVAL_POLICIES`、`NEVER_SENTENCE`/`ASK_SENTENCE`/`POLICY_NOTICE_NAMES`、`approvalStateDefinition`（`stateSchema`, `init`, `apply` 引用保持）、`setApprovalPolicy`（严格 `TypeError`）、`ApprovalService`（`inject=['sessionProjections']`, Schemastery `Config` `~standard.validate`, `[Service.init]` `fiber.uid === null` 守卫, `systemPrompt` `approval:policy` 上下文及顺序, `setPolicy` 幂等与切换通知, `overrideOf` `null`→`undefined`, `request` 回合开启守卫与 `approval/asked`+`approval/decided` 审计配对及可选字段省略, `decide` 预取消检查 / `'never'` 前置短路 / Promise 链同步抛错与异步拒绝收敛 `'unavailable'` / 非词表结果归一化 / `AbortSignal` 竞速与双路径移除监听）。
2. **纯净度与验证证据**：
   - 12 文件、`+1927 / -0`；零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 CRLF、`wt-guard.ps1` `clean`、全部跨包 `use` 仅经 `<pkg>.index.*`、全部 `JsCallable` 均 2 字段（`UaCb`, `SpCb`）、`TAG_*` 对齐 `vendor/cosmokit/src/misc.at:5-19`。
   - `p072_cmp/compare-receipt.json`：全部 `exits` `0`；`vitest=41/41`（`pending=0`）、`type_probe=0`、`auto_cases=4`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=748bc4eef7acaffc`、`ts_resolved_imports` 覆盖 `index.ts` 与 `types.ts`。
   - `tests/test_dsh_072_user_approval.py`：`3/3 OK`（`684.555s`，含 2 负控 + 4 语义变异）；`tests/test_dsh_011_verify_contract.py`：`4/4 OK`（`203.609s`）；回归 `071` (`32/32`) / `070` (`12/12`) / `069` (`26/26`) / `027` (`probe`) 全部 `PASS`。

## 发现清单

### Blocking（0 项）

无。

### Non-Blocking（6 项）

- **[N1]** `p072_src/source-check.json`（早于 `askOrder` 修正）中的 `target_test_sha256` 与基线不同；`test_01_check_source_and_purity` 与合后复验均基于最新文件。
- **[N2]** `src/index.at:288-297`：构造函数快照 `defaultPolicy` 而非动态读 `config.policy`（`Config` 只读时无影响）。
- **[N3]** `src/index.at:415-417`：`proj_apply` 仅在双方均为 `TAG_STR` 时对未变 `approval/policy` 复用 `cur`。
- **[N4]** `src/index.at:188-190,376-397`：`stateSchema` 暴露最小 `parse`/`safeParse` 面（非完整 Zod 实例）。
- **[N5]** 双端探针未直接断言中止/结算后 `listeners.length === 0` 及晚到拒绝（实现已双路径清理并收敛，上游 Vitest `41/41` 已覆盖）。
- **[N6]** `upstream/dsh.lock` `expected_type_imports` 保留 `verify.py` 扫描器对 `index.ts:315` 模板字面量的原始匹配项 `"${POLICY_NOTICE_NAMES[previous]}"`。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 6
```
