# PLAN-219 · `@deepseek-ai/dsh-api-session-controller` Client Core（15/40 文件，累计 31/40）

- **状态**：已完成并归档（分支 `plan-219-dev`，工作树 `D:/autostack/.wt/musk-219/auto-musk`，Round 2 复审 `VERDICT: PASS`）
- **上游基线**：`D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置依赖**：`PLAN-001/002/010/022/027/034/036/043/044/048/052/065/066/080/201/202/203/204/208/217/218`
- **本批范围（15/40）**：
  - `packages/api/session-controller/src/client/contract/{events,session,sessions,snapshot}.ts`
  - `packages/api/session-controller/src/client/{ordered-baseline,scope,session-wire-event,time-zone,transport}.ts`
  - `packages/api/session-controller/src/client/sessions/{history-records,lineage,notifier,projection-store,remotes,assistant-stream}.ts`
- **推迟至后续批次（9/40）**：
  - `client/sessions/{session,manager,service}.ts`、`client/index.ts`（`PLAN-220`）
  - `agent.ts`、`commands.ts`、`list.ts`、`skill-catalog.ts`、`index.ts`（待 `session-query` / `util-time` 闭合）

## 验收契约

1. 纯 Auto（零 `.rs`、零 FFI、零 CRLF、零 `use.rs`/`extern "C"`/`prop_own_value`）。
2. `check-source 219` 通过（15 份 symbol map 与 `upstream/dsh.lock` 全对齐）。
3. `compare 219` 通过：9 份上游 Vitest spec `309/309`、15 模块 TS 严格类型探针（`exactOptionalPropertyTypes: true`）、4 用例 / 8 条双端轨迹逐字节一致。
4. `tests/test_dsh_219_api_session_controller_client_core.py` `4/4 OK`（8/8 唯一锚点逻辑变异被 `"TS vs Auto divergence"` 击杀）。
5. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
6. 归档、rebase、`git range-diff`、`--ff-only` 合入 `main`、清理工作树与分支、`main` 回放 `3/3 OK`。
