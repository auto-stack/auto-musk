# PLAN-148 · `@deepseek-ai/dsh-fs-observation-policy` 文件观测状态与读写守卫插件（**2/2 完整包**）

- **状态**：实施中（2026-12-27）
- **基线提交**：`323007c`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `066`

## 目标

完整移植 `@deepseek-ai/dsh-fs-observation-policy`（全部 2/2 源码文件：`src/types.ts`、`src/index.ts`），提供基于事件门控的 `fs/write-intent`、`fs/edit-intent`、`fs/delete-intent`、`fs/observed` 观测状态与版本 CAS 守卫（纯 Auto，零 `.rs`，零原生绑定）。

## 范围

1. **包清单与纯 Auto 实现**：
   - `packages/fs/fs-observation-policy/pac.at`
   - `packages/fs/fs-observation-policy/src/types.at`（镜像 `src/types.ts`, blob `e9d9a3d8825b727ed6b9677693c8f32e31f4cd0a`）
   - `packages/fs/fs-observation-policy/src/index.at`（镜像 `src/index.ts`, blob `a0bd5031c46e9cb22f630d82d9d6f606250c67f9`）
2. **来源映射与锁文件**：
   - `upstream/maps/packages/fs/fs-observation-policy/src/{types,index}.toml`
   - `upstream/dsh.lock`：`[leaves."148"]`（`scc_shared_targets = []`，`scc_deferred_sources = []`，1 条 `scc_peer_sources`，主 `test`/`test_blob` `policy.spec.ts`）
3. **验证与变异测试**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["148"]`
   - `tools/dsh/probes/dsh-fs-observation-policy{,-types}.ts`
   - `packages/fs/fs-observation-policy/tests/dsh_fs_observation_policy.spec.at`
   - `tests/test_dsh_148_fs_observation_policy.py`（5 项语义变异，`max_workers=1`）

## 验收标准

- `check-source 148` PASS（无未映射符号、无非 barrel 跨包引用、零 `.rs`、零 CRLF）
- `compare 148` PASS（上游 `policy.spec.ts` 全绿，TS 与 Auto 4 cases / 8 traces 零差异）
- `tests/test_dsh_148_fs_observation_policy.py` 全绿（4/4 OK，5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）
