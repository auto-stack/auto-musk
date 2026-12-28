# PLAN-156 独立复审 · `@deepseek-ai/dsh-repeat-tool-reminder`（1/1，闭合 `packages/guard/` 2/2）

- **复审日期**：2026-12-28
- **被审提交**：`plan-156-dev` @ `cddfa7c`（基线 `6b79e0f`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **结论**：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）

## 审计摘要

1. **Diff 与范围**：10 文件（`+1321`，零删除，无 `__pycache__`/`.pyc`），严格限定于 `PLAN-156`；确认 `packages/guard/` 2/2（`timeout-policy` + `repeat-tool-reminder`）对齐上游 `9c2670d3bce5`。
2. **源码等价（1/1）**：`name`、`Config`（默认值 `[3, 5, 8]` / `[]` / `[]` / `500`）与 `apply` 逐行对齐固定锚点 `9c2670d3`；覆盖阈值 fail-loud 校验/去重/升序排序（含 `-0` 与安全整数边界）、深层 UTF-16 键序规范化 JSON、锚定 `*` 通配过滤与 JS 行终止符排除、UTF-16 预览截断、`exec.agent` 可空保护、按 agent 链隔离、`agent/pre-step` `user` 重置、`tools/post-execute` 先计数后委托及 `prependContext` 顺序保留。
3. **独立校验与纯度**：复审子代理独立运行 `check-source 156` 通过（`manifests=397 vendor=9 symbols=3`）；零 `.rs`、零 CRLF、零禁用 token，跨包导入全部走 `*.index.*` barrel；5 项变异锚点唯一、`ISO_ROOT_DIRS` + `max_workers=1`。

## 非阻塞意见（6）

1. `chains` 在无 `WeakMap` 环境下使用数组按 `same_ref` 匹配，条目保留至 `user` 的 `agent/pre-step` 重置或插件卸载。
2. `rr_num_str` 未区分 `Infinity`/`-Infinity` tag `14`/`15`，直调 `apply()` 的异常文案可能回退 `"NaN"`（常规插件加载经 `config_schema()` 拦截）。
3. 探针 mock 下游决策使用 `{ action: 'accept' | 'block' }`，与 `PostToolDecision` 字段名略有简写；插件仅浅拷贝并附加 `additionalContexts`，双端等价。
4. 探针未单独覆盖非整数 `thresholds`、正则元字符转义与非有限数字错误文案。
5. `on_post_execute` 在 `promise_resolve(...)` 前直接调用 `next()`，同步抛出不会自动转化为 rejected Promise。
6. `docs/plans/156-dsh-repeat-tool-reminder.md` 状态将在合入收尾提交中更新并归档。
