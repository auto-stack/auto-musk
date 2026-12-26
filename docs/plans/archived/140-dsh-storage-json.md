# PLAN-140 · `@deepseek-ai/dsh-storage-json` JSON 持久化存储后端（**5/5 完整包**，`packages/storage/` **3/4**）

- **状态**：已完成并归档（2026-12-27）
- **基线提交**：`2b7d70a`（`main`）
- **实施提交**：`905ceaf`（`plan-140-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `068`

## 目标

移植 `@deepseek-ai/dsh-storage-json` 全部 5 个源码文件（`src/{index,atomic,format,single-unit,per-record-unit}.ts`），提供基于 JSON 的 `single` 单文件布局与 `per-record` 分记录目录布局存储后端，涵盖原子写入（临时文件 + rename + `fsyncDirectory`）、版本兼容性校验、失败回滚、旧版单文件升级引导（保留原文件）、两阶段 `.deleting` 暂存删除与恢复隔离（`unknown-state` + `AggregateError`）、`.bak.<stamp>` 备份与 Cordis 插件生命周期管理。完成后 **`packages/storage/` 达成 3/4**（CLI 持久化前置就绪）。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/storage/storage-json/pac.at`
   - `packages/storage/storage-json/src/{atomic,format,single_unit,per_record_unit,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/storage/storage-json/src/{index,atomic,format,single-unit,per-record-unit}.toml`（含诚实 `[gaps]` 声明：纯 Auto 内存 VFS 宿主接缝）
   - `upstream/dsh.lock`：`[leaves."140"]` + 4 条 `[[leaves."140".scc_peer_sources]]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["140"]`（`expected_vitest_count=58`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-storage-json{,-types}.ts`
   - `packages/storage/storage-json/tests/dsh_storage_json.spec.at`
   - `tests/test_dsh_140_storage_json.py`（含 5 项语义变异）

## 验收结果

- `check-source 140`：PASS（`manifests=397 vendor=9 symbols=13`）
- `compare 140`：PASS（`vitest=58/58 auto_cases=4 traces=8 bin_sha256=dd176eb1a9683814`）
- `tests.test_dsh_140_storage_json`：`Ran 4 tests in 580.166s OK`（5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 5`
