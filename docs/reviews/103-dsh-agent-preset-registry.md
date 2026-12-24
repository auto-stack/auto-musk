# PLAN-103 独立复审 · `@deepseek-ai/dsh-agent-preset-registry` 挂载与注册表服务（第 2/2 片，闭合 8/8）

- **复审轮次**: R1（只读）
- **被审提交**: `e9a4d08a41c700b94447be773e8f16579dd49dc9` (`e9a4d08`)
- **分支 / 工作树**: `plan-103-dev` / `D:/autostack/.wt/musk-103/auto-musk`
- **复审子代理**: `7e95bb0c-4221-489a-986d-b7e6b15fc8c4`
- **结论**: `VERDICT: PASS`
- **阻塞问题**: `blocking_findings: 0`
- **非阻塞问题**: `non_blocking_findings: 4`

## 核查要点

1. **工作树、范围与卫生**：`status --short` 干净；`e9a4d08` 恰好 11 文件（`3782 insertions`）；`tools/dsh/verify.py` 单 hunk 新增 `PLAN_SPECS["103"]` 且 `PLAN_SPECS["060"]` 未改动；`packages/preset/agent-preset-registry` 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、全部 LF-only；跨包导入严格走桶导出（`mount.at`: 21、`index.at`: 60、`spec.at`: 33，0 违规）。
2. **上游语义与锁映射对齐**：对比固定提交 `9c2670d3bce5275e0d1610272958121af87787bb`，`mount.ts`/`index.ts` 全部导出与映射、3 项 `RemoteError` 错误码与载荷、3 项 `@Remote` 描述符（含 `exportName`）、`PresetTree` `subtree`/`subgroup` 保留与空 `commit`、`withinFiber` 对象身份、`leakedServices`/`serviceForMount`、`auditRows`（含 `AggregateError` 与 `cause: AggregateError`）、`mt_call_fiber_await` + `mt_audit_step`、`defaultId` volatile 代理、`register`/`unregister` 幂等、`diagnostic` Loader 等待重审、`retain` 竞态重检、`bind`/`join`/`rebind`/`collect`、`composeFrom`、`recompose` 工具变更异常隔离、`select` 串行化与回合锁、`acquireScope` `Symbol.asyncDispose`、`compositionInventory` 未激活 `!!js` 不执行全部核验通过；`scc_deferred_sources = []`（闭合整包 8/8）。
3. **负例、变异与收据**：2 项负例与 5 项唯一锚点非等价语义变异全部有效。新鲜 `check-source 103` → `PASS`（`manifests=397 vendor=9 symbols=18`）；收据 `C:/Users/zhaop/AppData/Local/Temp/auto-musk-dsh-103-btr5_gt0/compare-receipt.json`（全项 exit `0`、`vitest=44/44`、`pending=0`、`type_probe=0`、`first_diff=null`、`traces=8`、`a2r_dispatches=1`、`legacy_dispatches=0`、`auto_rt_budget=33554432`、`auto_consumed_files` `158/158` 与 `e9a4d08` 逐字节一致）均核验通过。

## 非阻塞问题

1. `packages/preset/agent-preset-registry/src/index.at:510-536`：`order: NaN` 与 `undefined`/`null`/`Infinity` 比较时，`apr_has_order(NaN)` 为 `true` 会将其排在缺失/`Infinity` 之前（上游 `(NaN ?? Infinity) - Infinity` 为 `NaN` 会回落至 `id.localeCompare`）。
2. `packages/preset/agent-preset-registry/src/index.at:1276-1305`：`compositionInventory` 在 `await diagnostic()` 之前预先读取 `defaultId`（仅在并发修改 `selectedDefault` 时可观测）。
3. `packages/preset/agent-preset-registry/src/mount.at:104-121` & `index.at:150-167`：`mt_str_cmp` / `apr_str_cmp` 按 UTF-16 码元排序而非 `localeCompare`（与仓库既有约定一致）。
4. `packages/preset/agent-preset-registry/src/mount.at:190-198`：`mt_is_error_like` 为结构化检查，会将含字符串 `name`/`message` 的普通抛出对象视作 `Error`。
