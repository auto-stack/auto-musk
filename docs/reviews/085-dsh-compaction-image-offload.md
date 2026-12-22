# PLAN-085 独立复审报告：`@deepseek-ai/dsh-compaction-image-offload`

- 审查轮次：R1
- 结论：**`VERDICT: PASS`**
- `blocking_findings`: `0`
- `non_blocking_findings`: `2`
- 审查对象：`plan-085-dev` @ `99b3fdae5529fc27062247faf2c5fdf874fd8506`（基线 `main` @ `4a898056ca0c564d1a3c38c278e377e94b13a314`）
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 审查代理：`self`（只读独立审查，会话 `0747cc7a-3f1f-4866-89f5-b682567bf4ed`）

## 1. 纯 Auto 与工程卫生（PASS）

- `git diff --name-only main...99b3fda`：严格 16 个 `PLAN-085` 文件。
- 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 `__pycache__`、全部 16 文件 LF-only（`crlf=0`）、`wt-guard.ps1` 输出 `clean`。
- 跨包 `use` 仅经 `<pkg>.index.*` barrel；`JsCallable`（`ProjCb`, `CioCb`, `MockCb`）均严格 2 字段；`TAG_*` 常量与 `vendor/cosmokit/src/misc.at:5-20` 完全一致。
- `pac.at` 仅声明 `cosmokit`、`schemastery`、`cordis`、`util_values`、`dsh_llm`（`dsh-session`、`dsh-agent`、`dsh-compaction` 为上游纯类型引用）。

## 2. 上游语义对齐（PASS）

- `upstream/dsh.lock` 全部 7 个 blob 哈希与上游 `9c2670d3bce5275e0d1610272958121af87787bb` 完全一致。
- `project_message.at`：`offload_message_images` 按深度优先索引、惰性结构共享克隆、设置 `offloaded: true`、精确重复/越界报错并 `deep_freeze`。
- `projection.at`：`image_offload_projection`（`type: "image/offload"`）严格校验键数、规范非负安全整型（含 `-0` 拒绝）、重复 `seq`、当前表面节点、事件类型与严格递增 `imageIndexes`；`context.messages` 与 `dsh_session/src/surface.at` 字符串键对象契约一致。
- `image_offload.at`：`offload_oldest_images` 仅扫描 `user/message` 与 `tool/result`，跳过已卸载图片且仅在有目标时追加 `'image/offload'`。
- `index.at`：`apply(ctx)` 注册投影并挂载 `agent/request-error`（返回 `Promise<{ kind: 'retry' }>`）与 `compaction/summary-error`（校验 `is_llm_error`、`code`、`failure.offloadImages`、`signal?.throwIfAborted()`，返回 `true`）。

## 3. 非阻塞发现（2 项）

1. `packages/compaction/compaction-image-offload/src/project_message.at:51-77`：若绕过 `image_offload_projection` 直接传 `-0`（`TAG_NEG_ZERO=11`）给 `offload_message_images`，`pm_idx_matches` 返回 `false` 且 `pm_idx_label` 输出 `"undefined"`（经投影入口已被 `pr_is_index` 提前拒绝）。
2. `packages/compaction/compaction-image-offload/src/project_message.at:133-136`：对非数组 `message.content` 显式抛出 `Error("image/offload: message content must be an array")`，对合法 `Message` 无影响。

## 4. 独立复验回执

- `check-source 085`：`PASS`（`manifests=397, vendor=9, symbols=6, scc_deferred_sources=[]`）
- `compare 085`：`PASS`（`vitest=38/38, pending=0, type_probe=0, auto_cases=4 == ts_cases, traces=8, first_diff=null, proof.engine="a2r", legacy_dispatches=0, binary_sha256=842f69e19662125bcf6f152db8f5932a549d03a7cc2a29979ddfaf9cd4ce95bc`）
- `ts-resolved-imports.json`：含全部 4 份运行时 `.ts`（`project-message.ts`, `image-offload.ts`, `projection.ts`, `index.ts`）。
