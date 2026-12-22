# PLAN-085: `@deepseek-ai/dsh-compaction-image-offload`（持久化图片卸载投影与恢复插件）

- 状态：已完成
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 整包闭合：`4/4`（`packages/compaction/compaction-image-offload/src/{project-message,projection,image-offload,index}.ts`，`scc_deferred_sources = []`）
- 前置计划：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-036`, `PLAN-048`, `PLAN-052`, `PLAN-056`, `PLAN-084`

## 范围

1. `packages/compaction/compaction-image-offload/pac.at`：纯 Auto 包 `dsh_compaction_image_offload`，运行时依赖 `cosmokit`、`schemastery`、`cordis`、`util_values`、`dsh_llm`（`dsh-session`、`dsh-agent`、`dsh-compaction` 为上游纯类型引用）。
2. `packages/compaction/compaction-image-offload/src/{project_message,projection,image_offload,index}.at`：
   - `offload_message_images`（深度优先图片索引、结构共享、深度冻结、精确重复/越界错误）
   - `image_offload_projection`（规范非负安全整型含 `-0` 拒绝、重复/缺失/非当前节点/非输入事件/非严格递增拒绝、优先读取 `context.messages`）
   - `offload_oldest_images`（仅扫描 `user/message` / `tool/result`，跳过已卸载图片，仅在有目标时追加 `'image/offload'`）
   - `name` / `plugin_inject` / `apply`（注册消息投影、监听 `agent/request-error` 返回 `Promise<{ kind: 'retry' }>`、监听 `compaction/summary-error` 校验 `is_llm_error` + `signal.throwIfAborted()` 返回 `true`）
3. `packages/compaction/compaction-image-offload/tests/compaction_image_offload.spec.at`、`tools/dsh/probes/compaction-image-offload{,-types}.ts`、`upstream/maps/packages/compaction/compaction-image-offload/src/*.toml`、`tests/test_dsh_085_compaction_image_offload.py`（2 负例 + 5 语义变异）。
4. `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `085`。
