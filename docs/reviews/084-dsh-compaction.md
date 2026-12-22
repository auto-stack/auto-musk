# PLAN-084 独立复审报告：`@deepseek-ai/dsh-compaction`

- 审查轮次：R1
- 结论：**`VERDICT: PASS`**
- `blocking_findings`: `0`
- `non_blocking_findings`: `5`
- 审查对象：`plan-084-dev` @ `bc826d8d4885620fdcd78103ed6d6d652e864d18`（基线 `main` @ `df20a866abad07911d3e3a7715bcf0f296aee915`）
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 审查代理：`self`（只读独立审查，会话 `69e86022-b357-4c7d-a727-fea07eb8c97a`）

## 1. 纯 Auto 与工程卫生（PASS）

- `git diff --name-only main...bc826d8`：严格 18 个 `PLAN-084` 文件（`1438` insertions, `0` deletions）。
- 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 `__pycache__`、全部 18 文件 LF-only（`crlf=0`）、`wt-guard.ps1` 输出 `clean`。
- 跨包 `use` 仅经 `<pkg>.index.*` barrel；`JsCallable`（`CpCb`, `FakeCb`）均严格 2 字段；`TAG_*` 常量与 `vendor/cosmokit/src/misc.at:5-20` 完全一致。
- `dsh-brand`、`dsh-llm`、`dsh-commands`、`dsh-session` 为上游纯类型引用，仅 `@deepseek-ai/cordis` 为运行时导入，正确匹配 `pac.at` 仅依赖 `cosmokit`、`schemastery`、`cordis`。

## 2. 上游语义对齐（PASS）

- `upstream/dsh.lock` 全部 7 个 blob 哈希与上游 `9c2670d3bce5275e0d1610272958121af87787bb` 完全一致。
- `brand.at` / `types.at`：`compaction_id` 恒等品牌辅助；`types.ts` 为纯类型声明合并，Auto 模块再导出 `brand.compaction_id`。
- `checkpoint.at`：`compact_checkpoint_source` 构建冻结对象（缺失 `source_command_id` 时省略键）；`is_compact_checkpoint_source` 匹配 `kind === "compact-checkpoint"`。
- `tool_pairing.at`：按身份缓存（`weak_identity_key` / `container_id() + 1`），`tp_extend_cache` 先验证完整未见尾部再原子提交，代际/长度回退（`cached_gen != generation || cached_len > seqs_len`）基于 `fresh` 重建，三处错误文案逐字符对齐上游。
- `index.at`：`make_manual_compaction_error` 定义 `name`、`code`、`message`、`stack` 及可选 `cause`；`CompactionEngine` 继承 `Service("compaction")` 并设置 ES 类描述符。

## 3. 非阻塞发现（5 项）

1. `packages/compaction/compaction/src/tool_pairing.at:171`：`tp_gp(ev.share(), "seq").as_int() != seq` 未先检查 `tag() == TAG_INT`，损坏的非空事件缺少或非整型 `seq` 时在 `seq == 0` 处可能误匹配。
2. `packages/compaction/compaction/src/index.at:37-50`：`make_manual_compaction_error` 的 `name`/`code` 为不可枚举、`cause` 仅检查 `TAG_OBJECT` 自有键、且返回普通对象而非继承 `Error.prototype`。
3. `packages/compaction/compaction/src/checkpoint.at:35-38`：`is_compact_checkpoint_source` 经 `cp_gp` 对 `null`/`undefined` 返回 `false`，与上游 `source.kind` 抛 `TypeError` 略有差异。
4. `packages/compaction/compaction/src/tool_pairing.at:19-95`：`_tp_cache_box` 以强引用 `List<JsVal>` 代替 `WeakMap`（纯 Auto 常见约束，已暴露 `tp_cache_reset()` 供测试隔离）。
5. `upstream/maps/packages/compaction/compaction/src/index.toml:35-49`：`[[tests]]` 的 `case_1`..`case_3` 上游标签挂载在 `compaction.spec.ts` 条目名下，仅 `case_4` 直接对应 `disposing the fiber unregisters ctx.compaction (HMR safety)`。

## 4. 独立复验回执

- `check-source 084`：`PASS`（`manifests=397, vendor=9, symbols=8, scc_deferred_sources=[]`）
- `compare 084`：`PASS`（`vitest=16/16, pending=0, type_probe=0, auto_cases=4 == ts_cases, traces=8, first_diff=null, proof.engine="a2r", legacy_dispatches=0, binary_sha256=b7cfb5067fde671e`）
- `ts-resolved-imports.json`（60 项）：含全部 4 份运行时 `.ts`（`brand.ts`, `checkpoint.ts`, `index.ts`, `tool-pairing.ts`）。
