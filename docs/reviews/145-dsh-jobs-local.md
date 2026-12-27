# PLAN-145 独立复审记录

- **复审对象**：`plan-145-dev` @ `a8dc2ef`（基线 `348794d`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- **复审代理**：独立只读 `self` 子代理（`2799747a-486e-40ee-92bc-eef9612f9472`）
- **结论**：**`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 6`）

## 分项结论

1. **Pure Auto 与工作树卫生 — PASS**：`packages/jobs/jobs-local` 零 `.rs`，全部 14 个文本文件 LF 换行，零禁词（`use.rs`/`extern "C"`/`prop_own_value`），跨包导入全走 `*.index.*` barrel，无重复 `use` + `pub use`；`tools/dsh/verify.py` 仅新增 `ts_typeprobe_cordis_dts`（默认 `False`）与 `PLAN_SPECS["145"]`。
2. **上游一致性 — PASS**：`ring.at`（`OutputRing` 绝对偏移、`utf8_tail` 续字节回退、`gapBefore`、`earliest`）、`events.at`（`JobLayer`、`JobEventHub`、`unscoped` 实时读取、`global` + `chainLayers`、异常隔离与告警格式）、`pump.at`（`start_pump` 首次同步排空、`deadline` 轮询、`spill` 回调、`gapBefore`、终态排空）、`index.at`（`TASK_WAIT_TIMEOUT`、`LocalJobRegistry` 全生命周期、隔离、暂存写入、单次 `result` 投递、终态裁剪、`kill`/`wait`/`remove`/`attachController`、`settle`/`guardSource`/`disposeOwned`/`disposeAll`/`cancelForTeardown`）全面对齐上游。
3. **来源映射与锁文件 — PASS**：`[leaves."145"]` 全部 6 个 blob 及 4 份 map 的 `test_blob` 与上游 `9c2670d3bce5275e0d1610272958121af87787bb` 精确一致，`scc_shared_targets = []`，`scc_deferred_sources = []`。
4. **双端探针与变异测试 — PASS**：`check-source 145` PASS（`manifests=397 vendor=9 symbols=18`），`compare 145` PASS（`vitest=109/109 auto_cases=6 traces=12 bin_sha256=936c5bf48ece3683`），`test_01`/`test_02`/`test_04` OK，`test_03_mutations_killed` 5/5 变异以 `"TS vs Auto divergence"` 击杀（`Ran 1 test in 443.780s OK`）。

## 非阻塞发现（6 项）

1. `packages/jobs/jobs-local/src/index.at:1110,1157,1386-1388`：`events_subscribe` 与 `attachController` 使用 `st.selfCtx` 而非 Cordis service proxy 访问上下文 `this.ctx`；跨 preset 通过代理调用 `{ owners: 'scope' }` 时需后续改为 getter 并读取 `this_arg.ctx`。
2. `packages/jobs/jobs-local/src/index.at:1058-1071`：`dispose_all_after` 在调用完 `detach()` 后才清空 `ownerCleanups`（上游先清空再调用）。
3. `packages/jobs/jobs-local/src/index.at:1335`：`js_local_job_registry_ctor` 额外在基类 `JobRegistry.ctor_js()` 上定义了 `Config`。
4. `packages/jobs/jobs-local/src/events.at:216-222`：`unscoped` 在遍历前做了快照，同轮 `emit` 内若前序监听器退订后序监听器，仍会派发一次。
5. `packages/jobs/jobs-local/src/pump.at:163`、`packages/jobs/jobs-local/src/index.at:775,933,969`：参数校验错误消息省略了上游 `: got ${JSON.stringify(...)}` 后缀。
6. `docs/plans/145-dsh-jobs-local.md:3`：状态将在归档步骤更新为已完成。
