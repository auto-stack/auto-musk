# PLAN-082 交付报告：`@deepseek-ai/dsh-subprocess`

- 状态：已完成（整包闭合 `4/4`，`scc_deferred_sources = []`）
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 实施提交：`ed42ce78d7ea7715654846bf96bd3a8c68da7f6d`
- 独立复审：[docs/reviews/082-dsh-subprocess.md](../reviews/082-dsh-subprocess.md)（R1 **`VERDICT: PASS`**，`blocking_findings: 0`，`non_blocking_findings: 4`）
- 计划文档：[docs/plans/archived/082-dsh-subprocess.md](../plans/archived/082-dsh-subprocess.md)

## 交付内容

- `packages/subprocess/subprocess/pac.at`：纯 Auto 包 `dsh_subprocess`，依赖 `cosmokit`、`schemastery`、`cordis`、`dsh_error`、`dsh_http_proxy`。
- `packages/subprocess/subprocess/src/{types,error,control,index}.at`（4/4 闭合，零 `.rs`、零 `use.rs`、零 `extern "C"`）；`control.toml` `[gaps]` 记录 `node:net` `Socket({ fd: 7 })` 与 `process.env` 宿主接缝。
- `packages/subprocess/subprocess/tests/subprocess.spec.at`、`tools/dsh/probes/subprocess{,-types}.ts`、`upstream/maps/packages/subprocess/subprocess/src/{types,error,control,index}.toml`、`tests/test_dsh_082_subprocess.py`（2 负例 + 5 语义变异）。
- `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `082`（`win32` 按上游 `vitest.config.ts:48` 跳过 Vitest，非 Windows 校验 `16/16`）。

## 验证回执

- `check-source 082`：`PASS`（`manifests=397, vendor=9, symbols=11, scc_deferred_sources=[]`）
- `compare 082`：`PASS`（`vitest=skip(probe)` on `win32` per upstream `vitest.config.ts:48`, `type_probe=0, auto_cases=4 == ts_cases, traces=8, first_diff=null, proof.engine="a2r", legacy_dispatches=0`）
  - 实施树二进制：`dacbd9f1ad24cbc42b2c1351bab5eb2c4096f5d21e8e8ce03f3e6663d433f945`
  - 复审树二进制：`8f9b6abe05e5de688c499c5522d2a5fb95f4adcba4f819af0d150e5eb9aaadf9`
  - `ts-resolved-imports.json` 含全部 4 份运行时 `.ts`（`types.ts`, `error.ts`, `control.ts`, `index.ts`）
- `tests/test_dsh_082_subprocess.py`：`3/3 OK`（`1149.918s`，2 负例 + 5/5 语义变异击杀）
- `tests/test_dsh_011_verify_contract.py`：`4/4 OK`（`262.854s`）
- 交叉回归：`compare 076` (`96/96`)、`compare 081` (`37/37`) 全绿
- 工程卫生：`CRLF=0`, `BAD=0`, `RS=0`, `wt-guard: clean`
