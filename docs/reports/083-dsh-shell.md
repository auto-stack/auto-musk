# PLAN-083 交付报告：`@deepseek-ai/dsh-shell`

- 状态：已完成（整包闭合 `3/3`，`scc_deferred_sources = []`）
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 实施提交：`089f6bac9bdc1ca378978185afb7b01738073e0d`
- 独立复审：[docs/reviews/083-dsh-shell.md](../reviews/083-dsh-shell.md)（R1 **`VERDICT: PASS`**，`blocking_findings: 0`，`non_blocking_findings: 3`）
- 计划文档：[docs/plans/archived/083-dsh-shell.md](../plans/archived/083-dsh-shell.md)

## 交付内容

- `packages/shell/shell/pac.at`：纯 Auto 包 `dsh_shell`，运行时依赖 `cosmokit`、`schemastery`、`cordis`、`dsh_subprocess`（`dsh-sandbox` 为纯类型引用）。
- `packages/shell/shell/src/{types,render,index}.at`（3/3 闭合，零 `.rs`、零 `use.rs`、零 `extern "C"`）。
- `packages/shell/shell/tests/shell.spec.at`、`tools/dsh/probes/shell{,-types}.ts`、`upstream/maps/packages/shell/shell/src/{types,render,index}.toml`、`tests/test_dsh_083_shell.py`（2 负例 + 5 语义变异）。
- `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `083`。

## 验证回执

- `check-source 083`：`PASS`（`manifests=397, vendor=9, symbols=3, scc_deferred_sources=[]`）
- `compare 083`：`PASS`（`vitest=7/7, pending=0, type_probe=0, auto_cases=4 == ts_cases, traces=8, first_diff=null, proof.engine="a2r", legacy_dispatches=0`）
  - 实施树二进制：`860ef8ad6be500194f3298ca3e3c6dd79ccbe749773997e13195838030d069e6`
  - 复审树二进制：`9f493fa86c2136a41204b4d9e2d8d9cefdee4199ba20e230a90095d204e166e4`
  - `ts-resolved-imports.json` 含全部 3 份运行时 `.ts`（`types.ts`, `render.ts`, `index.ts`）
- `tests/test_dsh_083_shell.py`：`3/3 OK`（`1207.559s`，2 负例 + 5/5 语义变异击杀）
- `tests/test_dsh_011_verify_contract.py`：`4/4 OK`（`298.531s`）
- 交叉回归：`compare 082` (`skip(probe)`, `traces=8`) 全绿
- 工程卫生：`CRLF=0`, `BAD=0`, `RS=0`, `wt-guard: clean`
