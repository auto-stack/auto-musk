# PLAN-097 交付报告 · `@deepseek-ai/dsh-user-questions`

- **状态**: 已完成并通过独立只读复审（R1 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 4`）
- **功能提交**: `19bf850`（`plan-097-dev`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/interaction/user-questions/src/{types,timed-wait,projection,index}.ts` (4/4)
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；`[package_imports]` 校验 `cordis.index`）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 097` | `PASS`（`manifests=397`, `vendor=9`, `symbols=16`, `scc_deferred_sources=[]`） |
| `compare 097` | `PASS`（Vitest `74/74`, `pending=0`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=51d60112a4c86c11`） |
| `test_dsh_097_user_questions.py` + `011` | `7/7 OK`（`Ran 7 tests in 1431.643s`，2 负例 + 5/5 非等价语义变异被杀） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 4` |

## 关键记录

- `upstream/dsh.lock` 使用 `verify.scan_ts_imports` 严格对齐 4 个源文件的静态/类型导入（含 `index.ts` 重复 `./projection.ts`、`types.ts` 与 `projection.ts` 的 `/types` 与 `/brand` 子路径）。
- 审查并补齐 `DUPLICATE_WAIT` 守卫、客户端 `ASK_TIMED_OUT` 转 `{ pending: true, callId }`、`attachWait` 空异步迭代器（`Symbol.asyncIterator` + `return`）、共享 `emptyView` 与 `"callIds must be unique"` 错误透传。
- 运行时与编译修复：`JsVal` 使用 `.as_f64()` 与 `.arr_splice_remove_one(...)`、模块级 `_tw_timers` 改为 `List<JsVal>` 盒子封装、`js_timed_question_wait_ctor` 显式传入 `proto` 对象、`uq_is_user_question_error` 改为原型链遍历（保留 `domain_preserved: true`）、`svc_init` 通过 `promise_then(binding, ret_undef, undefined)` 返回 `Promise<void>` 避免 `Fiber` 触发 Cordis `Invalid effect`。
- 变异测试收紧：将 `user_questions.spec.at` 夹具中两处 `TIMED_WAIT_PARAMETER` 改为字面量 `"timeout"`，并在 `case_3` step 1 双端输出 `timed_param`，使 `wrong-timed-param-const` 变为真正非等价变异并被稳定击杀（5/5）。
- 4 项非阻塞建议已记录于复审报告（`types.at`/`types.toml` 可选展示字段、`timed_wait_flush_timers()`/`NO_PROVIDER` 保持/空迭代器补充覆盖、`is_timed_ask_user_question_schema` 自有属性 vs `in`、`wire_obj_unused_ok` 命名）。
