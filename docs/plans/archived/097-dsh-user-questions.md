# PLAN-097: `@deepseek-ai/dsh-user-questions`

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-user-questions` (`packages/interaction/user-questions`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/types.ts`、`src/timed-wait.ts`、`src/projection.ts`、`src/index.ts` (4/4)
- 测试文件: `tests/user-questions.spec.ts`、`tests/projection.spec.ts`、`tests/timed-wait.spec.ts`
- 目标包: `packages/interaction/user-questions` (`dsh_user_questions`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_timeout`, `dsh_typert_protocol`, `dsh_llm`, `dsh_scope`, `dsh_session`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`）

## 目标与验收

1. 逐字镜像 `types.ts`、`TimedQuestionWait`（`attach` 认领暂停与释放恢复、`close`、父信号取消隔离、`Symbol.asyncIterator`）、`projection.ts`（`ASK_USER_QUESTION_TOOL`/`TIMED_WAIT_PARAMETER`、`isTimedAskUserQuestionSchema`、`questionsOf`、`applyUserQuestionEvent`、`foldUserQuestions`、`userQuestionProjectionDefinition` v2、缓存 `emptyView`、`callIds must be unique`、`inheritedEventCount`、`tool/ptc-dispatch`）与 `UserQuestionService`（继承 `TypertRemoteService`、`@Remote answer`、`@Remote({ mode: 'stream' }) attachWait`、`ask()`、`askTimed()` 与 `queuedReplies` 生命周期）。
2. `check-source 097` 通过，无 `scc_deferred_sources`。
3. `compare 097` 通过：Vitest `74/74`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`。
4. `tests/test_dsh_097_user_questions.py` `3/3 OK`（2 个负例 + 5/5 非等价语义变异被杀），`tests/test_dsh_011_verify_contract.py` `4/4 OK`。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
