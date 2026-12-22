# PLAN-089 独立复审报告 — `@deepseek-ai/dsh-jobs`

- 复审结论: `VERDICT: PASS`
- `blocking_findings: 0`
- `non_blocking_findings: 4`
- 分支/提交: `plan-089-dev` @ `80d76a4e39927bf9ddc01a2093f6cefd745f1a99` (base `main` @ `224a84d8734bc669470815c306dd0e7e199e00c4`)
- 固定上游: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- Worktree 卫生: `wt-guard: clean`、`CRLF=0`、零 `__pycache__`、零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`

## 校验摘要

1. 语义一致: `job_id`、`JOB_ACTIVITY_KIND = "job"`、7/7 `JOB_ERROR_CODES`、`JobError`（基于 `dsh_error.index.HarnessError`）、`install_job_archive_admission`（`workspace/session-activity` 过滤与合并、`workspace/session-stop` 终止与异常隔离告警）、`JobRegistry`（`Service('jobs')`、直接挂载拦截与 `Service.define_subclass` 原型链保留）均与固定上游逐项一致。
2. 验证收据: `check-source 089` PASS；`compare-receipt.json` 显示 `vitest=15/15`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=09bcf74faa4fc89f695e255cc5a88296c2c64f5936f95fbce97ff910a68ce0db`；`test_dsh_089_jobs.py` `3/3 OK`（2 负例 + 5/5 变异被杀）；`test_dsh_011_verify_contract.py` `4/4 OK`。
3. 非阻塞项（4）:
   - `upstream/maps/packages/jobs/jobs/src/index.toml:29-43` 受 `verify.py` 仅校验 `upstream_spec_rel` 限制，`[[tests]]` 将 3 条 `error.spec.ts`/`archive-admission.spec.ts` 行为挂在 `service.spec.ts` 标题下。
   - `packages/jobs/jobs/src/error.at` 中 `TAG_UNDEFINED`/`TAG_NULL` 未使用；`_base` 调用 `HarnessError.new_simple` 而不是 `derived`；`options.has_own("cause")` 仅查自有属性。
   - `packages/jobs/jobs/src/archive_admission.at` 若 `owner` 非字符串（`undefined`）时默认空串 `""`（对非空 `SessionId` 无影响）。
   - 上游更新 `HEAD` (`d87fa15e`) 后续移除了 `JOB_BACKGROUND_DISABLED`（7 → 6）；本实现严格匹配固定提交 `9c2670d3`（7 项）。
