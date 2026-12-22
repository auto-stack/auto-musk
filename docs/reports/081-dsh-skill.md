# PLAN-081 交付报告：`@deepseek-ai/dsh-skill`

- 状态：已完成（整包闭合 `1/1`，`scc_deferred_sources = []`）
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 实施提交：`8e20b90e68682b03f1704c567684d1d86fb30647`
- 独立复审：[docs/reviews/081-dsh-skill.md](../reviews/081-dsh-skill.md)（R1 **`VERDICT: PASS`**，`blocking_findings: 0`，`non_blocking_findings: 7`）
- 计划文档：[docs/plans/archived/081-dsh-skill.md](../plans/archived/081-dsh-skill.md)

## 交付内容

- `packages/skill/skill/pac.at`：纯 Auto 包 `dsh_skill`，6 项运行时依赖（`cosmokit`、`schemastery`、`cordis`、`util_values`、`dsh_timeout`、`dsh_scope`）；`dsh_llm` 仅用于上游类型扩展。
- `packages/skill/skill/src/index.at`：镜像 `packages/skill/skill/src/index.ts`（blob `9c6bbf0ccfc87dfce966de1c9e83cb66275066af`），零 `.rs`、零 `use.rs`、零 `extern "C"`。
- `packages/skill/skill/tests/skill.spec.at`、`tools/dsh/probes/skill{,-types}.ts`、`upstream/maps/packages/skill/skill/src/index.toml`、`tests/test_dsh_081_skill.py`（2 项负例 + 5 项语义变异）。
- `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `081`。

## 验证回执

- `check-source 081`：`PASS`（`manifests=397, vendor=9, symbols=7, scc_deferred_sources=[]`）
- `compare 081`：`PASS`（`vitest=37/37, pending=0, type_probe=0, auto_cases=4 == ts_cases, traces=8, first_diff=null, proof.engine="a2r", legacy_dispatches=0`）
  - 实施树二进制：`cd1eabfa5b7c5d92c312b042a42ee9dd47f729355c4a177aa88efe86754899cd`
  - 复审树复验：`bin_sha256=847eeca71967fb9e`
  - `ts-resolved-imports.json` 含 `packages/skill/skill/src/index.ts`
- `tests/test_dsh_081_skill.py`：`3/3 OK`（`751.823s`，2 负例 + 5/5 语义变异击杀）
- `tests/test_dsh_011_verify_contract.py`：`4/4 OK`（`209.759s`）
- 交叉回归：`compare 080` (`8/8`)、`compare 043` (`60/60`)、`compare 036` (`102/102`) 全绿
- 工程卫生：`CRLF=0`, `BAD=0`, `RS=0`, `wt-guard: clean`
