# PLAN-085 交付报告：`@deepseek-ai/dsh-compaction-image-offload`

- 状态：已完成（整包闭合 `4/4`，`scc_deferred_sources = []`）
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 实施提交：`99b3fdae5529fc27062247faf2c5fdf874fd8506`
- 独立复审：[docs/reviews/085-dsh-compaction-image-offload.md](../reviews/085-dsh-compaction-image-offload.md)（R1 **`VERDICT: PASS`**，`blocking_findings: 0`，`non_blocking_findings: 2`）
- 计划文档：[docs/plans/archived/085-dsh-compaction-image-offload.md](../plans/archived/085-dsh-compaction-image-offload.md)

## 交付内容

- `packages/compaction/compaction-image-offload/pac.at`：纯 Auto 包 `dsh_compaction_image_offload`，运行时依赖 `cosmokit`、`schemastery`、`cordis`、`util_values`、`dsh_llm`（`dsh-session`、`dsh-agent`、`dsh-compaction` 为上游纯类型引用）。
- `packages/compaction/compaction-image-offload/src/{project_message,projection,image_offload,index}.at`（4/4 闭合，零 `.rs`、零 `use.rs`、零 `extern "C"`）。
- `packages/compaction/compaction-image-offload/tests/compaction_image_offload.spec.at`、`tools/dsh/probes/compaction-image-offload{,-types}.ts`、`upstream/maps/packages/compaction/compaction-image-offload/src/{project-message,projection,image-offload,index}.toml`、`tests/test_dsh_085_compaction_image_offload.py`（2 负例 + 5 语义变异）。
- `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `085`。

## 验证回执

- `check-source 085`：`PASS`（`manifests=397, vendor=9, symbols=6, scc_deferred_sources=[]`）
- `compare 085`：`PASS`（`vitest=38/38, pending=0, type_probe=0, auto_cases=4 == ts_cases, traces=8, first_diff=null, proof.engine="a2r", legacy_dispatches=0`）
  - 实施树二进制：`baf541294a52d709`
  - 复审树二进制：`842f69e19662125bcf6f152db8f5932a549d03a7cc2a29979ddfaf9cd4ce95bc`
  - `ts-resolved-imports.json` 含全部 4 份运行时 `.ts`（`project-message.ts`, `projection.ts`, `image-offload.ts`, `index.ts`）
- `tests/test_dsh_085_compaction_image_offload.py`：`3/3 OK`（`1304.644s`，2 负例 + 5/5 语义变异击杀）
- `tests/test_dsh_011_verify_contract.py`：`4/4 OK`（`213.350s`）
- 交叉回归：`compare 084` (`vitest=16/16, traces=8, bin_sha256=d68398a32b237779`) 全绿
- 工程卫生：`CRLF=0`, `BAD=0`, `RS=0`, `wt-guard: clean`
