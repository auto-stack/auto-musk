# PLAN-146 独立复审 · `@deepseek-ai/dsh-spill-policy`（4/4）

- **复审日期**：2026-12-27
- **被审提交**：`plan-146-dev` @ `9215878`（基线 `81568e7`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **结论**：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）

## 审计摘要

1. **Diff 与 `verify.py`**：共 16 文件（`+2557`），`tools/dsh/verify.py` 仅新增 `PLAN_SPECS["146"]`（`+69` 行，无副作用）。
2. **语义与分支等价（4/4）**：
   - `types.ts` ↔ `types.at`：`SpillPolicyExec` 载体。
   - `notice.ts` ↔ `notice.at`：`format_spill_notice`、`has_spill_notice`、`nt_is_omission`（最后 `" Omitted "` 扫描、前导零拒绝、`9007199254740991i64` 安全整数上限、`none`/`unknown`/`exact`、全文 `GUIDANCE_SEPARATOR` 查找）。
   - `retention.ts` ↔ `retention.at`：`retain_content`、UTF-16 代理对保护、ceil 二分 `(low + high + 1) / 2`、首部 `ceil(budget/2)` / 尾部 `floor(budget/2)`、同块 `head_units` 切片、尾部反转与 UTF-8 字节/图片省略计数。
   - `index.ts` ↔ `index.at`：`name`、`inject_services`、`config_schema`、`apply`（`maxInlineTokens` 校验、`prepend: true`）、`read` 跳过、`Object.hasOwn(decision, 'value')` 跳过、PTC 纯文本旁路、PTC 图片丢弃附加 `additionalContexts`（`create_user_message`）、图片计价错误路径、`resolve_image_attachment_access` + `js_json_stringify(readonlyPath)`、相邻文本合并与告警回退。
3. **锁文件与映射**：`upstream/dsh.lock` `[leaves."146"]` 所有 blob SHA、导入、`depends_on`（含 `"098"`）、`scc_shared_targets = []`、`scc_deferred_sources = []` 及 4 份 `.toml` 映射全部与固定提交一致。
4. **纯度**：零 `.rs`、零 CRLF、零禁用 token（`use.rs` / `extern "C"` / `prop_own_value`），跨包导入全部走 `*.index.*` barrel。
5. **探针与变异**：双端探针与 `.spec.at` 具备真实断言；5/5 变异锚点唯一且全部以 `"TS vs Auto divergence"` 击杀；`max_workers=1` 用于避免 Vitest PTC 子进程并发波动。

## 非阻塞意见（6）

1. `docs/plans/146-dsh-spill-policy.md:6`：`前置计划` 漏列 `098`（归档时已补齐）。
2. `tools/dsh/probes/dsh-spill-policy.ts:40`：存在未使用局部变量 `listeners`。
3. `packages/spill/spill-policy/src/index.at:106`：`sp_err_str` 对非字符串/非对象抛出值回退字面量 `"error"`。
4. `packages/spill/spill-policy/src/index.at:203-206,526`：`prov`/`model` 与 `has_parent` 使用 `TAG_UNDEFINED` / `!is_nullable`（`null` vs `undefined` 轻微差异）。
5. `packages/spill/spill-policy/src/index.at:633,638`：报错消息使用 `js_json_stringify(cap)` 且 `maxTokens` 以 `int` 存储。
6. `tools/dsh/probes/dsh-spill-policy.ts`：Case 4–5 未直接触发 3 个图片计价/附件路径错误分支（已由上游 54 个 Vitest 用例覆盖）。
