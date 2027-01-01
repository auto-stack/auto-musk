# PLAN-222 独立复审：`@deepseek-ai/dsh-session-format-catalog/message-projections`

- **复审结论**: `VERDICT: PASS`（`blocking_findings: 0`）
- **复审员**: `PLAN-222 Independent Reviewer`（`56734d8c-039a-4af7-90f6-b98affced888`，只读独立子会话）
- **上游基线**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **对应源码**:
  - `packages/session/session-format-catalog/src/message-projections.ts`（blob `d011783c12ef31fe23d405c67e1ec30ebd0b039e`）→ `packages/session/session-format-catalog/src/message_projections.at`

## 核验要点

- Pure Auto 合规：`packages/session/session-format-catalog/` 仅包含 `pac.at`、`src/message_projections.at`、`tests/dsh_session_format_catalog_message_projections.spec.at`，零 `.rs`、零 FFI、零 symlinks/junctions、零禁用 token、零 CRLF。
- 行为对齐：`message_projections.at:8-19` 与上游 `message-projections.ts:1-7` 等价，惰性单例缓存 `_projections_box` 返回同一非冻结 `JS_ARRAY` 容器并包含单例 `image_offload_projection()`。
- 符号映射、锁文件与 `verify.py`：`message-projections.toml`、`[leaves."222"]`（含 `depends_on = ["085"]` 与其余 5/6 文件 `scc_deferred_sources`）、`PLAN_SPECS["222"]`（无无关修改，Vitest 校准 `23/23`）全部一致。
- 双端探针与单测：3 用例覆盖成员/单例/非冻结/元素同一性、有效 `user/message` `image/offload` 投影及缺图/重复目标拒绝；`test_03` 4 项变异锚点唯一且真实有效。
- 范围隔离：未触碰 `PLAN-250+` 或兄弟工作树 `D:/autostack/.wt/musk-264`。

## 非阻塞备注（4 项）

1. TS 探针 `tools/dsh/probes/dsh-session-format-catalog-message-projections.ts:35-36` 对 `types`/`expected` 排序，Auto 探针当前未排序（当前仅 1 项 `["image/offload"]`，后续增加元素时可在 Auto 侧同步排序）。
2. `upstream/maps/packages/session/session-format-catalog/src/message-projections.toml:19` 将 `currentSessionMessageProjections` 标注为 `kind = "function"`（Auto 以惰性单例 getter 函数导出）。
3. `packages/session/session-format-catalog/pac.at:9-26` 包含测试专用依赖（`schemastery`、`cordis`、`dsh_session`、`dsh_llm`）；`src/message_projections.at` 本身仅导入 `cosmokit` 与 `dsh_compaction_image_offload`。
4. `tests/test_dsh_222_session_format_catalog_message_projections.py:55-65` 仅扫描 `packages/session/session-format-catalog/` 内的 CRLF/纯净度（复审已人工确认全部 10 个变更文件均为 LF）。

## 复审后单测补充说明

- 首轮 `test_03_mutations_killed` 中 `skip_push_projection` 因 `case_2` 直接对空数组调用 `arr_get(0)` + `proxy_apply` 触发 `spec cases incomplete: passed=1, marker=None, expected=3`（虽已击杀，但未命中严格 `"TS vs Auto divergence"` 断言）。按方案 Option A 仅在测试文件 `packages/session/session-format-catalog/tests/dsh_session_format_catalog_message_projections.spec.at` 的 `case_2`/`case_3` 顶部增加空数组/非对象防崩溃守卫（未修改已复审通过的 `src/message_projections.at`），重跑全量单测 `4/4 OK`（4/4 变异严格被 `"TS vs Auto divergence"` 击杀）。
