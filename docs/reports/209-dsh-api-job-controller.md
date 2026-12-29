# PLAN-209 交付报告 · `@deepseek-ai/dsh-api-job-controller`（**整包闭合 8/8**）

- **状态**：已完成并归档（2026-12-30）
- **实现与修复提交**：`8ff35aa`（初始移植，rebase 前 `8ee070c`）+ `a19bcc1`（Round 1 复审修复，rebase 前 `77bfeab`；rebase 至 `527b70c` / `PLAN-174` 后 `git range-diff` 三条提交均为 `=`，归档提交 `90d282f → 57aad7e`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/api/job-controller/src/{types,wake,rows,observe,index,client/model,client/service,client/index}.at`（`scc_deferred_sources = []`，**整包闭合 `@deepseek-ai/dsh-api-job-controller` 8/8**）
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-173~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `packages/api/job-controller/src/types.at` | `packages/api/job-controller/src/types.ts` | `4e5eceac72f073cc70be8a95271c835157056f5e` |
| `packages/api/job-controller/src/wake.at` | `packages/api/job-controller/src/wake.ts` | `489699cb3c0b29634aa0d4b48d4705dd9354cba8` |
| `packages/api/job-controller/src/rows.at` | `packages/api/job-controller/src/rows.ts` | `9ef65649797f9e715f462915127de5ee4dd760cf` |
| `packages/api/job-controller/src/observe.at` | `packages/api/job-controller/src/observe.ts` | `31b4682bed4da51073983d791a90d20b1f4dc931` |
| `packages/api/job-controller/src/index.at` | `packages/api/job-controller/src/index.ts` | `d056e288e4fceb9381176aac2a4938a2b6d9a325` |
| `packages/api/job-controller/src/client/model.at` | `packages/api/job-controller/src/client/model.ts` | `6f87a5d39e9378209062a2645e87cf34603712e5` |
| `packages/api/job-controller/src/client/service.at` | `packages/api/job-controller/src/client/service.ts` | `f9b900c406f220c69a4de58ebb3f0d8a8bfe4b6f` |
| `packages/api/job-controller/src/client/index.at` | `packages/api/job-controller/src/client/index.ts` | `98f93397324a124eea540446ec5cf85abc6d375a` |

- `package.json` blob：`3abf0c741de53a6ee489ebdb070c8da976506baf`
- 5 份上游测试 spec blob：
  - `rows.host.spec.ts`：`48bb30aedc06fed2921950bf8689b9062fb686c3`
  - `observe.host.spec.ts`：`bcfcb7b15069eb00ab6ae032be399762641192f2`
  - `kill.host.spec.ts`：`bfaf0c21417256bdc147d8877040764121aab6ac`
  - `model.client.spec.ts`：`34ea82327f1f4f3473179a22c244924dc9c86bd8`
  - `client-apply.client.spec.ts`：`0c84f432349f8d6f5e2300068ca04a229160812a`

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 209` | `PASS plan=209 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=27` |
| `compare 209` | `PASS plan=209 vitest=54/54 auto_cases=4 traces=8 bin_sha256=1e0c36ce6af12997`（`ts_typeprobe_relaxed_any=True` PASS，对齐 `PLAN-206`） |
| `tests.test_dsh_209_api_job_controller` | `Ran 4 tests in 1077.245s — OK`（`test_01`/`test_02`/`test_04` OK；`test_03_mutations_killed` 8/8 变异全部被 `"TS vs Auto divergence"` 击杀） |
| 差异与纯净度 | 24 个 PLAN-209 新增/改动文件（零改动 `PLAN-163~199`）；`packages/api/job-controller/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零残留 junction / `.am`；`wt-guard.ps1` `clean` |
| 独立复审 | Round 1 `FAIL`（`8ee070c`，2 阻塞 / 6 非阻塞）→ 修复 `77bfeab` → Round 2 **`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 4`，见[复审](../reviews/209-dsh-api-job-controller.md)） |

## 8/8 变异击杀清单

| 变异名 | 目标文件 | 验证不变量 | 结果 |
|---|---|---|---|
| `rows_wakes_on_output` | `src/rows.at` | 忽略 `output` 事件不唤醒 `rows` 流（`wokeOnOutput=false`） | 已击杀 |
| `observe_lossy_leaks_to_all_frames` | `src/observe.at` | `lossy` 仅附着首帧并在续帧复位 | 已击杀 |
| `kill_wrong_reason_string` | `src/index.at` | `kill` 固定传入 `"cancelled by the user"` | 已击杀 |
| `model_tail_splits_surrogate` | `src/client/model.at` | 128 KiB 尾截断不拆分 UTF-16 代理对（`drop_u16=101 > 64` 分治路径） | 已击杀 |
| `service_refcount_never_shares` | `src/client/service.at` | 同会话/任务引用计数共享单条流 | 已击杀 |
| `observe_accepts_negative_from` | `src/observe.at` | 拒绝负数 `from` 游标 | 已击杀 |
| `index_wrong_remote_method_key` | `src/index.at` | `REMOTE_METHOD_DESCRIPTOR` marker 使用 `method` 与 `invocation` | 已击杀 |
| `index_bare_proto_chain` | `src/index.at` | `JobController` 继承 `TypertRemoteService` / `Service` 原型链 | 已击杀 |

## 关键工程修复与闭环

1. **Auto 保留字与运行时原语对齐**：`client/model.at` 重命名保留字 `var view` → `var v_obj`；`wake.at` 使用 `cordis.index.promise_with_resolvers()` 替换不存在的 `create_promise`；`dsh_api_job_controller.spec.at` 修正 `ctx.share()`；用 `cmd /c rmdir` 安全清除 `packages/api/job-controller/deps/` 下两个遗留 junction 与 `.am/state.at`。
2. **避免 128 KiB 尾截断 `A2X_RT_BUDGET` 耗尽**：`client/model.at` 采用分治标量索引 `cm_utf16_len` / `cm_drop_utf16_prefix_scalars` 取代 $O(N^2)$ `str_to_utf16` + 逐字符拼接；`spec.at` 的 `t_repeat_a` 改为二进制倍增。
3. **Round 1 复审修复**：`index.at` 补齐标准 `REMOTE_METHOD_DESCRIPTOR` marker 格式与 `Service.define_subclass("JobController", typert_remote_service_ctor(), ...)` 继承链；`client/service.at` `pump_item` 增加 `try/catch` 统一走 `pump_err`；双端探针新增 `isTrs`/`isService`/`remoteMethods`、`from = 2**53`、`drop_u16 = 101 > 64` 断言。
4. **解锁后续**：`@deepseek-ai/dsh-api-job-controller`（8/8）闭合后，Desktop 直连关键路径可继续推进 **`PLAN-210`**（`api/workspace-files` 或 `api/workspace-controller`）。
