# PLAN-084: `@deepseek-ai/dsh-compaction`（抽象压缩服务接缝、检查点来源与工具配对平衡）

- 状态：实施中
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 整包闭合：`5/5`（`packages/compaction/compaction/src/{brand,types,checkpoint,tool-pairing,index}.ts`，`scc_deferred_sources = []`）
- 前置计划：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-048`, `PLAN-052`, `PLAN-074`

## 范围

1. `packages/compaction/compaction/pac.at`：纯 Auto 包 `dsh_compaction`，运行时依赖 `cosmokit`、`schemastery`、`cordis`（其余 workspace 依赖均为纯类型引用）。
2. `packages/compaction/compaction/src/{brand,types,checkpoint,tool_pairing,index}.at`：
   - `compaction_id`、`compact_checkpoint_source`（冻结对象）、`is_compact_checkpoint_source`
   - `tool_pairing_balanced_before` / `tool_pairing_balanced_after`（增量缓存、原子尾校验、代际/长度回退重建、孤儿与缺失/错位 seq 抛错）
   - `make_manual_compaction_error`、`CompactionEngine`（`Service('compaction')`）
3. `packages/compaction/compaction/tests/compaction.spec.at`、`tools/dsh/probes/compaction{,-types}.ts`、`upstream/maps/packages/compaction/compaction/src/*.toml`、`tests/test_dsh_084_compaction.py`（2 负例 + 5 语义变异）。
4. `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `084`（Vitest `16/16`：`compaction.spec.ts` 5 + `tool-pairing.spec.ts` 11）。
