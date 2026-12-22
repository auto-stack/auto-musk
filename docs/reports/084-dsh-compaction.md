# PLAN-084 交付报告：`@deepseek-ai/dsh-compaction`

- 状态：已完成（整包闭合 `5/5`，`scc_deferred_sources = []`）
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 实施提交：`bc826d8d4885620fdcd78103ed6d6d652e864d18`
- 独立复审：[docs/reviews/084-dsh-compaction.md](../reviews/084-dsh-compaction.md)（R1 **`VERDICT: PASS`**，`blocking_findings: 0`，`non_blocking_findings: 5`）
- 计划文档：[docs/plans/archived/084-dsh-compaction.md](../plans/archived/084-dsh-compaction.md)

## 交付内容

- `packages/compaction/compaction/pac.at`：纯 Auto 包 `dsh_compaction`，运行时依赖 `cosmokit`、`schemastery`、`cordis`（`dsh-brand`、`dsh-llm`、`dsh-commands`、`dsh-session` 为上游纯类型引用）。
- `packages/compaction/compaction/src/{brand,types,checkpoint,tool_pairing,index}.at`（5/5 闭合，零 `.rs`、零 `use.rs`、零 `extern "C"`）。
- `packages/compaction/compaction/tests/compaction.spec.at`、`tools/dsh/probes/compaction{,-types}.ts`、`upstream/maps/packages/compaction/compaction/src/{brand,types,checkpoint,tool-pairing,index}.toml`、`tests/test_dsh_084_compaction.py`（2 负例 + 5 语义变异）。
- `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `084`。

## 验证回执

- `check-source 084`：`PASS`（`manifests=397, vendor=9, symbols=8, scc_deferred_sources=[]`）
- `compare 084`：`PASS`（`vitest=16/16, pending=0, type_probe=0, auto_cases=4 == ts_cases, traces=8, first_diff=null, proof.engine="a2r", legacy_dispatches=0`）
  - 实施树二进制：`69185ade1f2e05d2`
  - 复审树二进制：`b7cfb5067fde671e`
  - `ts-resolved-imports.json` 含全部 4 份运行时 `.ts`（`brand.ts`, `checkpoint.ts`, `index.ts`, `tool-pairing.ts`）
- `tests/test_dsh_084_compaction.py`：`3/3 OK`（`1499.205s`，2 负例 + 5/5 语义变异击杀）
- `tests/test_dsh_011_verify_contract.py`：`4/4 OK`（`314.936s`，同长 `replace` 测试加强前执行，`verify.py` 未再改动）
- 工程卫生：`CRLF=0`, `BAD=0`, `RS=0`, `wt-guard: clean`
