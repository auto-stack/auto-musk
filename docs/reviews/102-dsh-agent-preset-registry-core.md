# PLAN-102 独立复审 · `@deepseek-ai/dsh-agent-preset-registry` 核心模块（第 1/2 片，6/8）

- **复审轮次**: R1（只读）
- **被审提交**: `8faa0fc`
- **分支 / 工作树**: `plan-102-dev` / `D:/autostack/.wt/musk-102/auto-musk`
- **复审子代理**: `fc495371-f344-4b7b-bf7f-c288f18be972`
- **结论**: `VERDICT: PASS`
- **阻塞问题**: `blocking_findings: 0`
- **非阻塞问题**: `non_blocking_findings: 6`

## 核查要点

1. **纯 Auto 与卫生**：`8faa0fc` 共 20 文件，零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、全部 LF-only。跨包导入严格走桶导出（`cosmokit.index`、`schemastery.index`、`cordis.index`、`loader.index`、`dsh_session.index`）；包内 `definition.entry_list_problem` 匹配；`mount.ts`/`index.ts` 通过 `scc_deferred_sources` 正确推迟至 `PLAN-103`。
2. **锁与映射**：6 份 TOML 的 `source_blob`/`test_blob` 与 `lock.package_manifest_blob`（`1ab64cd7`）全部与固定提交 `9c2670d3bce5275e0d1610272958121af87787bb` 精确匹配；`check-source 102` → `PASS`（`manifests=397 vendor=9 symbols=21`）。
3. **源码级语义对齐**：逐行核验 `preset.at`、`types.at`、`definition.at`、`display.at`、`session.at`、`composition_inventory.at`，文案、空值语义、`is_js_expr` / `try-catch` 条件分支、`combine_disabled` 优先级、`mounted_composition_rows` 前缀切片及 `active_composition_modules` 过滤完全一致。
4. **`vendor/loader/src/config_utils.at` 修复核验**：`typeof unknown` → `"undefined"`、`typeof unknown.x`/`typeof unknown[0]` → 抛 `ReferenceError`、字面量/`ctx`/`typeof typeof unknown`/空白/`do_eval == false`/后缀报错均正确；`agent_preset_registry_core.spec.at` 的 `eval_expr` 直接调用 `evaluate(JsVal.of_object(), ...)` 无特判。
5. **负例、变异与收据**：2 项负例（锁文件 `source_blob` 破坏 + 绕过桶导入注入）与 5 项唯一锚点非等价语义变异（`wrong-row-index-base`、`ignore-name-on-builtin-check`、`wrong-projection-state-version`、`wrong-combine-disabled-priority`、`skip-active-fiber-check`）全部确认有效。4 份收据（`102`: `90/90`、`028`: `33/33`、`029`: `33/33`、`030`: `35/35`）均全项 exit `0`、`pending=0`、`type_probe=0`、`first_diff=null`、`trace_steps_compared=8`、`a2r_dispatches=1`、`legacy_dispatches=0` 且消耗文件哈希与 `8faa0fc` 逐字节一致。

## 非阻塞问题

1. `vendor/loader/src/config_utils.at:541-551`：`typeof (unknown)` 未解包圆括号，抛出 `ReferenceError` 而非 `"undefined"`（可在后续跟进中支持括号解包）。
2. `packages/preset/agent-preset-registry/src/composition_inventory.at:213`：`grp_v.tag() == 2` 使用魔法数字 `2`，建议改用 `const TAG_BOOL int = 2`。
3. `packages/preset/agent-preset-registry/src/composition_inventory.at:273`：`eid.slice(plen, eid.len())` 按 UTF-8 字节切片，仅非 ASCII `owner.id` 可能与 JS UTF-16 `slice` 不同。
4. `packages/preset/agent-preset-registry/src/display.at:65-72`：显式匹配 4 个内置 ID，规避了上游 `Object.prototype` 键误判（建议保持）。
5. `packages/preset/agent-preset-registry/src/session.at:37-64`：鸭子类型 `agentPresetSchema`（仓库既有惯例），`proj_init` 以 `TAG_STR` 校验。
6. `packages/preset/agent-preset-registry/src/composition_inventory.at:116`：`ci_entries_array` 使用 `100000` 迭代上限防死循环。
