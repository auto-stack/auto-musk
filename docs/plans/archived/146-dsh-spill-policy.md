# PLAN-146 · `@deepseek-ai/dsh-spill-policy` 工具结果 token 预算与溢出策略（**4/4 完整包**）

- **状态**：已完成并归档（2026-12-27）
- **基线提交**：`81568e7`（`main`）
- **实施提交**：`9215878`（`plan-146-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `048`, `052`, `058`, `066`, `073`, `086`, `093`, `098`, `099`, `101`
- **交付报告**：[146-dsh-spill-policy.md](../../reports/146-dsh-spill-policy.md)
- **独立复审**：[146-dsh-spill-policy.md](../../reviews/146-dsh-spill-policy.md)

## 目标

完整移植 `@deepseek-ai/dsh-spill-policy`（全部 4/4 源码文件：`src/types.ts`、`src/notice.ts`、`src/retention.ts`、`src/index.ts`），为后续 `PLAN-147`（`dsh-spill-local`）闭合 `packages/spill/` 3/3 铺路。

## 范围

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/spill/spill-policy/pac.at`
   - `packages/spill/spill-policy/src/types.at`（镜像 `src/types.ts`, blob `3046e3efe5a270c37443d636a62138c906c9c962`）
   - `packages/spill/spill-policy/src/notice.at`（镜像 `src/notice.ts`, blob `1664a44018cb8b8b7d99099f5f0fe33d54fbf519`）
   - `packages/spill/spill-policy/src/retention.at`（镜像 `src/retention.ts`, blob `eb9768ed30628a454b5fcb79776ff3adac754c3c`）
   - `packages/spill/spill-policy/src/index.at`（镜像 `src/index.ts`, blob `faa60400df555be494d1eae0ea1bbcf6fb22c71a`）
2. **来源映射与锁文件**：
   - `upstream/maps/packages/spill/spill-policy/src/{types,notice,retention,index}.toml`
   - `upstream/dsh.lock`：`[leaves."146"]`（`scc_shared_targets = []`，`scc_deferred_sources = []`，3 条 `scc_peer_sources`，主 `test`/`test_blob` `spill-policy.spec.ts`）
3. **验证与变异测试**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["146"]`（覆盖全部 5 个上游 Vitest 文件，54/54）
   - `tools/dsh/probes/dsh-spill-policy{,-types}.ts`
   - `packages/spill/spill-policy/tests/dsh_spill_policy.spec.at`
   - `tests/test_dsh_146_spill_policy.py`（5 项语义变异，`max_workers=1`）

## 验收结果

- `check-source 146`：PASS（`manifests=397 vendor=9 symbols=8`）
- `compare 146`：PASS（`vitest=54/54 auto_cases=5 traces=10 bin_sha256=a587a317565aec7c`）
- `tests/test_dsh_146_spill_policy.py`：`test_01`/`test_02`/`test_04` OK，`test_03_mutations_killed` OK（`988.508s`，5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立只读复审：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）
