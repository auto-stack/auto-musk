# PLAN-072 交付报告 · `@deepseek-ai/dsh-user-approval`

- **状态**：已完成并经独立复审通过（`VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-user-approval`（整包闭合 `2/2`；`scc_deferred_sources = []`；解锁 111 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/072-dsh-user-approval.md) · [复审](../reviews/072-dsh-user-approval.md) · [index](../../upstream/maps/packages/interaction/user-approval/src/index.toml) / [types](../../upstream/maps/packages/interaction/user-approval/src/types.toml)

## 交付内容

- `packages/interaction/user-approval/pac.at`：纯 Auto 包定义，依赖 `cosmokit`、`schemastery`、`cordis`、`util_crypto`、`dsh_llm`、`dsh_scope`。
- `packages/interaction/user-approval/src/types.at`：`ApprovalRequestId`、`approval_request_id`、`ApprovalOutcome`、`ApprovalRequestEvent`。
- `packages/interaction/user-approval/src/index.at`：`APPROVAL_POLICIES`、`approval_state_definition`、`set_approval_policy`、`approval_config_schema`、`ApprovalService`（`overrideOf`, `setPolicy`, `request`, `decide`, `systemPrompt` `approval:policy` 上下文, `AbortSignal` 竞速与清理）。
- `packages/interaction/user-approval/tests/user_approval.spec.at`、`tools/dsh/probes/user-approval{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace。
- `upstream/dsh.lock`（`[leaves."072"]` + 1 `scc_peer_sources`）、2 份映射 TOML（`index.toml` 含 `[package_imports]`）、`tools/dsh/verify.py`（`PLAN_SPECS["072"]`）、`tests/test_dsh_072_user_approval.py`。

## 验证结果

| 验证项 | 结果 |
|---|---|
| `verify.py check-source 072` | PASS（`manifests=397`, `vendor=9`, `symbols=4`, `scc_deferred_sources=[]`） |
| `verify.py compare 072`（基线 `3d55049`） | PASS（`vitest=41/41`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=748bc4eef7acaffc`） |
| `tests/test_dsh_072_user_approval.py` | `3/3 OK`（`684.555s`；含 2 负控 + 4 语义变异） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（`203.609s`） |
| 跨计划回归（`071`/`070`/`069`/`027`） | 全部 PASS（`32/32`, `12/12`, `26/26`, `skip(probe)`） |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` CRLF, `wt-guard: clean` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 6`） |

## 排障记录

1. `index.toml` 初期 `[[tests]]` 引用了 `projection.spec.ts` 中的用例名，改为 `approval.spec.ts` 中的 `"contains a throwing answerer as unavailable"` 并映射到 `case_3_v03_request_audit_waterfall_and_containment`。
2. 双端探针修正 `createScope(ctx, agent)`（`scope.ctx.on`）、`SessionProjectionRegistry.create(...)` 插件挂载、`SESSION_FORMAT_VERSION`（`4`）、`session.snapshotEvents()`、`turn/end` `reason`、`assemble().contexts` 与 `askOrder` 默认 `-1`。

## 后续遗留（非阻塞）

见[复审报告](../reviews/072-dsh-user-approval.md) `[N1]`–`[N6]`。
