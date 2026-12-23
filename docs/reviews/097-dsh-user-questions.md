# PLAN-097 独立复审 · `@deepseek-ai/dsh-user-questions`

- **复审轮次**: R1（只读）
- **被审提交**: `19bf85071240940b163c7641bdd702c81ce8edfb` (`19bf850`)
- **分支 / 工作树**: `plan-097-dev` / `D:/autostack/.wt/musk-097/auto-musk`
- **结论**: `VERDICT: PASS`
- **阻塞问题**: `blocking_findings: 0`
- **非阻塞问题**: `non_blocking_findings: 4`

## 核查要点

1. **纯 Auto 与卫生**：15 个变更文件零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、零 `use cordis.runtime.*`，全部 LF-only，全部导入走 barrel。
2. **锁与映射完整性**：`upstream/dsh.lock` `[leaves."097"]` 及 3 个 `scc_peer_sources` 的全部 blob SHAs（manifest `ca2bb71b`、`index.ts` `2804b9ca`、test `b2097ba3`、`types.ts` `25340a30`、`timed-wait.ts` `cc43cd98`、`projection.ts` `06287b84`）与固定 `9c2670d3` 逐一匹配，`scc_deferred_sources = []`，4 份 TOML 符号与测试标题均正确。
3. **语义对齐**：
   - `types.at` 覆盖全部核心类型并由 `index.at` 重导出。
   - `timed_wait.at` 实现 `tw_schedule`/`tw_close`/父中止传播、`attach` 懒异步迭代器（`next`/`return`/`Symbol.asyncIterator`）与防重复释放。
   - `projection.at` 对齐 `ASK_USER_QUESTION_TOOL`/`TIMED_WAIT_PARAMETER`、`is_timed_ask_user_question_schema`、`questions_of`、`pr_answer_batch_of`、`apply_user_question_event`（含 `tool/ptc-dispatch`、`TOOL_OUTCOME_UNKNOWN`、`user-question-reply`）、缓存 `_pr_empty_view_box`、`stateVersion: 2`、`inheritedEventCount` 守卫与 `"callIds must be unique"`。
   - `index.at` 对齐 `UserQuestionError`、`UserQuestionService`、`svc_init`（返回 `Promise<void>`）、`ask()`（校验、意图、错误恢复、原型链保留域错误）、`askTimed()`（`BAD_TIMEOUT`/`DUPLICATE_WAIT`/`ASK_TIMED_OUT` 映射 `pending`/`NO_PROVIDER` 保持）、`answer()`（实时根校验、`REPLY_QUEUED`/`BAD_ANSWER`/`claimed`/`discarded`/`turn/end`）、`attachWait()`（空异步迭代器）与冻结 `REMOTE_METHOD_DESCRIPTOR`。
4. **验证与测试质量**：`user-questions-types.ts` 含 3 项 `@ts-expect-error`；`user-questions.ts` 与 `user_questions.spec.at` 4 用例 8 轨迹全同；`PLAN_SPECS["097"]` 覆盖全部 3 份上游 spec（`74/74`）；`test_dsh_097_user_questions.py` 含 2 负例与 5 项非等价变异（确认 `wrong-timed-param-const` 已非等价并被击杀）。
5. **债务扫描**：零 `TODO`/`FIXME`/`HACK`/`XXX`。

## 非阻塞备注

1. `types.at` 省略可选展示字段 `subject`/`display` 与 `AskUserQuestionItem.intent`（JS 运行时原样透传）；`types.toml` 未列 `AskUserQuestionIntent`/`AskUserQuestionAnswerItem`/`AskUserQuestionRequestEvent`（均已在 `types.at` 定义并在 `index.at` 重导出）。
2. `timed_wait.at` 使用确定性队列 `timed_wait_flush_timers()`，`user_questions.spec.at` 当前未单独触发其超时回调、`NO_PROVIDER` 保持及 `attachWait` 空迭代器分支。
3. `projection.at` 的 `is_timed_ask_user_question_schema` 使用 `pr_has_own`（上游为 `in`）；`pr_is_pending_result` 仅检查 `TAG_OBJECT`；`proj_apply` 对 `seq`/`inheritedEventCount` 使用 `.as_int()`。
4. `user_questions.spec.at` 辅助函数 `wire_obj_unused_ok` 命名有误导性（实际在 `case_3` 中用于借用 `wire` 作为 `this_arg`）。
