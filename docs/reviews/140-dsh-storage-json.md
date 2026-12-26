# PLAN-140 独立复审记录

- **复审对象**：`plan-140-dev` @ `905ceafdaa61a13823992fb59b282906ccd7f1c4`（基线 `2b7d70a`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- **复审代理**：独立只读 `self` 子代理（`3f7d184c-b0cd-448e-b183-0fbeedf8b3c3`）
- **结论**：**`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 5`）

## 分项结论

1. **Pure Auto 与工作树卫生 — PASS**：零 `.rs`、零 `.pyc`、零禁词（`use.rs`/`extern "C"`/`prop_own_value`），全部 7 个 `.at` 及新增 `.py`/`.ts`/`.toml` 文件 LF 换行，跨包导入全走 `.index.*` barrel；`tools/dsh/verify.py` 仅新增 `"140"`（未触碰 `"086"` 或其他计划）。
2. **上游一致性 — PASS**：全部 5 个源码文件（`index`/`atomic`/`format`/`single-unit`/`per-record-unit`）语义与上游逐项对齐：错误码/消息、`compatibleVersions`、`is_safe_key` ASCII 校验、旧版单文件引导（保留原文件）、两阶段 `.deleting` 暂存删除与恢复隔离（`unknown-state` + `AggregateError`）、`.bak.<YYYYMMDDHHmm>` 备份、失败回滚、`close` 排空 `inFlight`、重复打开拒绝与 Cordis 插件生命周期；内存 VFS 接缝已于 `index.toml` `[gaps]` 如实声明。
3. **来源映射与锁文件 — PASS**：复审独立复跑 `check-source 140` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=13`）；`upstream/dsh.lock` 与 5 份 `.toml` map 哈希与 `git ls-tree` 完全一致，`scc_deferred_sources = []`。
4. **双端探针与变异测试 — PASS**：4 用例 / 8 轨迹对齐上游 `json-backend.spec.ts` + `per-record-batch.spec.ts`（`58/58`）；5 项变异锚点唯一且全绿击杀（`Ran 4 tests in 580.166s OK`）。

## 非阻塞发现（5 项）

1. `packages/storage/storage-json/src/format.at:183`：`doc.tag() != TAG_OBJECT` 对 JSON 数组根（`[]`）报 `"file is not a JSON object"`，上游 JS（`typeof [] === 'object'`）落入 `"missing or foreign unit header"`（错误码同为 `malformed-medium`，上游单测未断言具体文案）。
2. 存在少量未引用死代码/导入：`src/index.at:113-117`（`del_opening_err` 分支）、`src/atomic.at:17`（`TAG_STR`）、`src/format.at:16`（`TAG_NULL`）、`tests/dsh_storage_json.spec.at:100-104`（`fail_write` 与 `vfs_set_hooks`）。
3. `packages/storage/storage-json/src/per_record_unit.at:346-352`：`bootstrap_legacy` 使用 `promise_all(ps)` 并发写入迁移记录（上游为顺序 `for ... await`），因每表键与临时文件名唯一，最终状态等价。
4. `packages/storage/storage-json/src/per_record_unit.at:330`：`bootstrap_legacy` 额外拒绝数组 `tables`（`tables.tag() != TAG_OBJECT`），边界行为更安全。
5. `tools/dsh/probes/dsh-storage-json.ts` 与 `dsh_storage_json.spec.at` 未在双端探针中直接注入磁盘故障以覆盖写回滚、暂存删除恢复或 `unknown-state` 隔离（代码路径均已如实移植）。
