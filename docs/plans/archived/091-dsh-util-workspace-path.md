# PLAN-091: `@deepseek-ai/dsh-util-workspace-path`

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-util-workspace-path` (`packages/util/workspace-path`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/file-address.ts`、`src/index.ts` (2/2)
- 测试文件: `tests/file-address.spec.ts`、`tests/file-media-url.spec.ts`、`tests/index.spec.ts`
- 目标包: `packages/util/workspace-path` (`dsh_util_workspace_path`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`）

## 目标与验收

1. 逐字镜像 `dsh-resource://file/` 地址编解码、严格 UTF-8 校验与全部工作区路径/显示/`fileMediaUrl` 辅助函数。
2. `check-source 091` 通过，无 `scc_deferred_sources`。
3. `compare 091` 通过：Vitest `84/84`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`。
4. `tests/test_dsh_091_util_workspace_path.py` `3/3 OK`（2 个负例 + 5/5 语义变异被杀），`tests/test_dsh_011_verify_contract.py` `4/4 OK`。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
