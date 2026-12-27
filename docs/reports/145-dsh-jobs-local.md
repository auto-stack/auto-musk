# PLAN-145 交付报告 · `@deepseek-ai/dsh-jobs-local` 进程内后台任务注册表（**4/4 完整包，闭合 `packages/jobs/` 3/3**）

- **交付日期**：2026-12-27
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-145-dev` @ `a8dc2ef`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[145-dsh-jobs-local.md](../reviews/145-dsh-jobs-local.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/ring.ts` | `fb4bcb3c5b05f7afb34a3dbed838ea81ef1a35f4` | `src/ring.at` |
| `src/events.ts` | `8c13e4dd9c9498ed08c2a6a61f833db7f6405319` | `src/events.at` |
| `src/pump.ts` | `4cd98e0dea2ed182ad9af515f125a6159ad6f574` | `src/pump.at` |
| `src/index.ts` | `378aaf0c0827be55778c147c6c607142bbea568b` | `src/index.at` |

> 至此 **`packages/jobs/` 3/3 全部闭合**（`PLAN-089` `dsh-jobs`、`PLAN-142` `dsh-tool-jobs`、`PLAN-145` `dsh-jobs-local`）。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 145` | PASS（`manifests=397 vendor=9 symbols=18`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 145` | PASS（`vitest=109/109 auto_cases=6 traces=12 bin_sha256=936c5bf48ece3683`） |
| 常规单测（`01`/`02`/`04`） | `python -B -m unittest -v tests/test_dsh_145_jobs_local.py` | `test_01`/`test_02`/`test_04` OK（总耗时 913.598s） |
| 5 项变异击杀（`03`） | `python -B -m unittest -v tests.test_dsh_145_jobs_local.Plan145JobsLocalTest.test_03_mutations_killed` | `Ran 1 test in 443.780s OK`（5/5 以 `"TS vs Auto divergence"` 击杀） |

## 执行期间修复

1. `src/events.at`：`sub_unscoped_effect` 与 `sub_unscoped_undo` 改为每次直接读取 `hub.unscoped`，避免退订替换数组后引用过期数组。
2. `src/ring.at`：保存 `tail_len` 后直接将 `tail` 移入 `or_decode_utf8`，移除不支持的 `List<int>.clone()`。
3. `tools/dsh/verify.py`：新增 `ts_typeprobe_cordis_dts` 并在 `PLAN_SPECS["145"]` 启用（以 `vendor/cordis` 自身 tsconfig 构建 `.d.ts`，同时保持 `dsh-jobs-local` 在 `strict: true` / `noImplicitAny: true` 下通过类型探针）；更新精确 Vitest 总数为 `109`。
4. 探针修复：`createScope(...).ctx`、`case_6` 微任务等待、`dsh_jobs_local.spec.at` 的 `push_warn`（`st.arr_push`）与 `run_staged`（`gp(st, "promise")`）及 `arr_at` 越界防护。
5. `tests/test_dsh_145_jobs_local.py`：将未在 `case_2` 活跃期覆盖的 `skip_owner_filter_check` 替换为 `skip_scope_layer_delivery`（5/5 全绿击杀）。
